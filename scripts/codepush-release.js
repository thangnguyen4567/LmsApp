#!/usr/bin/env node
/**
 * Đẩy bản OTA (CodePush) cho AILearning lên server nội bộ
 * https://codepush.vnresource.net:2080 — xem docs/huong-dan-ota-codepush.md.
 *
 * Vì sao không dùng thẳng `code-push-standalone release-react`:
 *   - CLI dò Hermes theo cú pháp cũ (`enableHermes` trong build.gradle,
 *     `:hermes_enabled` trong Podfile) nên với RN 0.84 nó KHÔNG biên dịch sang
 *     bytecode; thêm `--useHermes` thì nó tìm hermesc ở
 *     react-native/sdks/hermesc — RN 0.84 đã chuyển sang node_modules/hermes-compiler.
 *   - Tài khoản CLI dùng chung (vnr.developer.hrm) thấy app của MỌI dự án HRM.
 *     Gõ nhầm tên app là đè bundle AILearning lên app khách khác — nên tên app
 *     bị khoá cứng ở đây.
 * Script tự bundle + biên dịch bằng đúng hermesc mà gradle dùng, rồi gọi lệnh
 * `release` (đẩy nguyên thư mục) của CLI.
 *
 *   npm run codepush -- android --description "Sửa chữ nút Đăng nhập"
 *   npm run codepush -- ios -d Production -m --rollout 20 --description "..."
 *   npm run codepush -- android --dry-run          # chỉ build, không đẩy
 *   npm run codepush -- promote android            # Staging -> Production
 *   npm run codepush -- history android [-d Production]
 *   npm run codepush -- rollback android -d Production
 *
 * Tuỳ chọn:
 *   -d, --deployment <Staging|Production>  mặc định Staging
 *   --description "<text>"                  bắt buộc khi đẩy bản (kèm commit git tự động)
 *   -m, --mandatory                         bản bắt buộc
 *   --rollout <1-100>                       % máy nhận bản
 *   -t, --target <version|range>            mặc định lấy version native hiện tại
 *   -y, --yes                               bỏ hỏi xác nhận khi đụng Production
 *   --dry-run                               build bundle, in lệnh sẽ chạy, không đẩy
 */
const {Buffer} = require('buffer');
const {spawnSync, execSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const ROOT = path.resolve(__dirname, '..');

// KHOÁ CỨNG — chỉ hai app này. Không nhận tên app từ dòng lệnh.
const APPS = {
  android: {
    appName: 'AILearning_Android',
    bundleName: 'index.android.bundle',
  },
  ios: {
    appName: 'AILearning_IOS',
    bundleName: 'main.jsbundle',
  },
};
const DEPLOYMENTS = ['Staging', 'Production'];

// Magic number đầu file bytecode Hermes (little-endian 0x1F1903C103BC1FC6).
const HERMES_MAGIC = Buffer.from('c61fbc03c103191f', 'hex');

function fail(msg) {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = {
    command: 'release',
    platform: null,
    deployment: 'Staging',
    description: null,
    mandatory: false,
    rollout: null,
    target: null,
    yes: false,
    dryRun: false,
  };
  const rest = [...argv];
  if (['release', 'promote', 'history', 'rollback'].includes(rest[0])) {
    opts.command = rest.shift();
  }
  while (rest.length) {
    const a = rest.shift();
    const next = () => {
      if (!rest.length) {
        fail(`Thiếu giá trị cho ${a}`);
      }
      return rest.shift();
    };
    if (a === 'android' || a === 'ios') {
      opts.platform = a;
    } else if (a === '-d' || a === '--deployment') {
      opts.deployment = next();
    } else if (a === '--description' || a === '--des') {
      opts.description = next();
    } else if (a === '-m' || a === '--mandatory') {
      opts.mandatory = true;
    } else if (a === '--rollout' || a === '-r') {
      opts.rollout = next();
    } else if (a === '-t' || a === '--target') {
      opts.target = next();
    } else if (a === '-y' || a === '--yes') {
      opts.yes = true;
    } else if (a === '--dry-run') {
      opts.dryRun = true;
    } else {
      fail(`Tham số không hợp lệ: ${a}`);
    }
  }
  if (!opts.platform) {
    fail('Thiếu nền tảng: android hoặc ios');
  }
  // Cho phép gõ thường (staging/production) nhưng chuẩn hoá về đúng tên trên server.
  const dep = DEPLOYMENTS.find(
    d => d.toLowerCase() === String(opts.deployment).toLowerCase(),
  );
  if (!dep) {
    fail(`Deployment phải là ${DEPLOYMENTS.join(' hoặc ')}`);
  }
  opts.deployment = dep;
  if (opts.rollout !== null) {
    const n = Number(opts.rollout);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      fail('--rollout phải là số nguyên 1-100');
    }
  }
  return opts;
}

/** Version native mà bản OTA nhắm tới — phải khớp version của bản đã cài. */
function readNativeVersion(platform) {
  if (platform === 'android') {
    const gradle = fs.readFileSync(
      path.join(ROOT, 'android/app/build.gradle'),
      'utf8',
    );
    const m = gradle.match(/versionName\s+"([^"]+)"/);
    if (!m) {
      fail('Không đọc được versionName trong android/app/build.gradle');
    }
    return toSemver(m[1]);
  }
  const pbx = fs.readFileSync(
    path.join(ROOT, 'ios/LMS.xcodeproj/project.pbxproj'),
    'utf8',
  );
  const versions = [
    ...new Set([...pbx.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map(m => m[1])),
  ];
  if (versions.length !== 1) {
    fail(
      `MARKETING_VERSION trong project.pbxproj không thống nhất (${versions.join(
        ', ',
      )}) — dùng -t để chỉ định`,
    );
  }
  return toSemver(versions[0].replace(/"/g, ''));
}

/**
 * CLI bắt version đích đủ 3 số (semver). iOS đang để MARKETING_VERSION = 25.0;
 * SDK/server CodePush coi app version "25.0" là "25.0.0" khi so khớp nên chỉ
 * cần bù ".0".
 */
function toSemver(v) {
  return /^\d+\.\d+$/.test(v) ? `${v}.0` : v;
}

function gitInfo() {
  try {
    const sha = execSync('git rev-parse --short HEAD', {cwd: ROOT})
      .toString()
      .trim();
    const dirty =
      execSync('git status --porcelain --untracked-files=no', {cwd: ROOT})
        .toString()
        .trim() !== '';
    return {sha, dirty};
  } catch {
    return {sha: 'unknown', dirty: true};
  }
}

function hermescPath() {
  const osBin = {win32: 'win64-bin', darwin: 'osx-bin'}[process.platform] ||
    'linux64-bin';
  const exe = process.platform === 'win32' ? 'hermesc.exe' : 'hermesc';
  const p = path.join(ROOT, 'node_modules/hermes-compiler/hermesc', osBin, exe);
  if (!fs.existsSync(p)) {
    fail(`Không thấy hermesc tại ${p} — chạy npm install`);
  }
  return p;
}

/** CLI cài global từ D:\CodePush\cli (package code-push-cli). Gọi thẳng bằng node để khỏi lo quoting của cmd. */
function codePushCli() {
  if (process.env.CODEPUSH_CLI) {
    return process.env.CODEPUSH_CLI;
  }
  const globalRoot = execSync('npm root -g').toString().trim();
  const p = path.join(globalRoot, 'code-push-cli/bin/script/cli.js');
  if (!fs.existsSync(p)) {
    fail(
      'Không thấy CLI code-push-standalone. Cài: cd D:\\CodePush\\cli && npm install -g ' +
        '(hoặc đặt biến CODEPUSH_CLI trỏ tới bin/script/cli.js)',
    );
  }
  return p;
}

function run(cmd, args, label) {
  console.log(`\n→ ${label}`);
  const r = spawnSync(cmd, args, {cwd: ROOT, stdio: 'inherit'});
  if (r.status !== 0) {
    fail(`${label} thất bại (exit ${r.status})`);
  }
}

function runCli(args, label) {
  run(process.execPath, [codePushCli(), ...args], label);
}

async function confirm(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await new Promise(res => rl.question(question, res));
  rl.close();
  return answer.trim().toLowerCase() === 'yes';
}

async function guardProduction(opts, what) {
  if (opts.deployment !== 'Production' && opts.command !== 'promote') {
    return;
  }
  if (opts.yes) {
    return;
  }
  const ok = await confirm(
    `\n⚠ ${what} — ảnh hưởng NGƯỜI DÙNG THẬT. Gõ "yes" để tiếp tục: `,
  );
  if (!ok) {
    fail('Đã huỷ');
  }
}

/** Bundle JS + biên dịch Hermes vào một thư mục sạch, giống bản build native. */
function buildBundle(platform) {
  const {bundleName} = APPS[platform];
  const work = path.join(os.tmpdir(), 'ailearning-codepush', platform);
  const outDir = path.join(work, 'CodePush');
  fs.rmSync(work, {recursive: true, force: true});
  fs.mkdirSync(outDir, {recursive: true});
  const bundleFile = path.join(outDir, bundleName);

  // Giống task gradle khi bật Hermes: --dev false, --minify false (hermesc tối ưu).
  run(
    process.execPath,
    [
      path.join(ROOT, 'node_modules/react-native/cli.js'),
      'bundle',
      '--platform',
      platform,
      '--dev',
      'false',
      '--minify',
      'false',
      '--entry-file',
      'index.js',
      '--bundle-output',
      bundleFile,
      '--assets-dest',
      outDir,
      '--sourcemap-output',
      path.join(work, `${bundleName}.packager.map`),
      '--reset-cache',
    ],
    `Bundle JS (${platform})`,
  );

  const hbc = path.join(work, `${bundleName}.hbc`);
  run(
    hermescPath(),
    ['-emit-binary', '-O', '-output-source-map', '-max-diagnostic-width=80', '-out', hbc, bundleFile],
    'Biên dịch Hermes bytecode',
  );
  fs.copyFileSync(hbc, bundleFile);

  const head = fs.readFileSync(bundleFile).subarray(0, 12);
  if (!head.subarray(0, 8).equals(HERMES_MAGIC)) {
    fail('Bundle sau khi biên dịch không phải Hermes bytecode');
  }
  const bcVersion = head.readUInt32LE(8);
  const sizeKb = Math.round(fs.statSync(bundleFile).size / 1024);
  console.log(
    `\n✔ Bundle: ${bundleFile} (${sizeKb} KB, Hermes bytecode v${bcVersion})`,
  );
  return outDir;
}

async function release(opts) {
  const {appName} = APPS[opts.platform];
  const target = opts.target || readNativeVersion(opts.platform);
  const git = gitInfo();
  if (!opts.description && !opts.dryRun) {
    fail('Thiếu --description "<mô tả thay đổi>"');
  }
  const description = `${opts.description || '(dry-run)'} [git ${git.sha}${
    git.dirty ? '+dirty' : ''
  }]`;

  console.log(
    `\nApp: ${appName} | Deployment: ${opts.deployment} | Target: ${target}` +
      `${opts.mandatory ? ' | BẮT BUỘC' : ''}${
        opts.rollout ? ` | Rollout ${opts.rollout}%` : ''
      }\nMô tả: ${description}`,
  );
  if (git.dirty) {
    console.warn(
      '⚠ Có thay đổi chưa commit — bản đẩy lên sẽ không truy lại được đúng từ git.',
    );
  }

  const outDir = buildBundle(opts.platform);

  const args = [
    'release',
    appName,
    outDir,
    target,
    '--deploymentName',
    opts.deployment,
    '--description',
    description,
  ];
  if (opts.mandatory) {
    args.push('--mandatory');
  }
  if (opts.rollout) {
    args.push('--rollout', String(opts.rollout));
  }

  if (opts.dryRun) {
    console.log(`\n[dry-run] Sẽ chạy: code-push-standalone ${args.join(' ')}`);
    return;
  }
  await guardProduction(opts, `Đẩy bản lên ${appName} / Production`);
  runCli(args, `Đẩy bản lên ${appName} / ${opts.deployment}`);
  runCli(
    ['deployment', 'history', appName, opts.deployment],
    'Lịch sử deployment',
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const {appName} = APPS[opts.platform];

  if (opts.command === 'release') {
    return release(opts);
  }
  if (opts.command === 'history') {
    return runCli(
      ['deployment', 'history', appName, opts.deployment],
      `Lịch sử ${appName} / ${opts.deployment}`,
    );
  }
  if (opts.command === 'promote') {
    // Đẩy NGUYÊN bản đang ở Staging (đã QC) sang Production — không build lại.
    const args = ['promote', appName, 'Staging', 'Production'];
    if (opts.description) {
      args.push('--description', opts.description);
    }
    if (opts.mandatory) {
      args.push('--mandatory');
    }
    if (opts.rollout) {
      args.push('--rollout', String(opts.rollout));
    }
    if (opts.dryRun) {
      console.log(`[dry-run] Sẽ chạy: code-push-standalone ${args.join(' ')}`);
      return;
    }
    await guardProduction(opts, `Promote ${appName} Staging -> Production`);
    return runCli(args, `Promote ${appName} Staging -> Production`);
  }
  if (opts.command === 'rollback') {
    const args = ['rollback', appName, opts.deployment];
    if (opts.dryRun) {
      console.log(`[dry-run] Sẽ chạy: code-push-standalone ${args.join(' ')}`);
      return;
    }
    await guardProduction(opts, `Rollback ${appName} / ${opts.deployment}`);
    return runCli(args, `Rollback ${appName} / ${opts.deployment}`);
  }
}

main().catch(e => fail(e.message));
