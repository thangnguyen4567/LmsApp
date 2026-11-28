// Jest không có native module CodePush — HOC trả nguyên component, sync no-op.
const codePush = () => Component => Component;

codePush.CheckFrequency = {ON_APP_START: 0, ON_APP_RESUME: 1, MANUAL: 2};
codePush.InstallMode = {
  IMMEDIATE: 0,
  ON_NEXT_RESTART: 1,
  ON_NEXT_RESUME: 2,
  ON_NEXT_SUSPEND: 3,
};
codePush.sync = jest.fn(() => Promise.resolve(0));
codePush.notifyAppReady = jest.fn(() => Promise.resolve());
codePush.getUpdateMetadata = jest.fn(() => Promise.resolve(null));
codePush.checkForUpdate = jest.fn(() => Promise.resolve(null));
codePush.restartApp = jest.fn();
codePush.UpdateState = {RUNNING: 0, PENDING: 1, LATEST: 2};

module.exports = codePush;
module.exports.default = codePush;
