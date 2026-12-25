// For play.test.js only (ab.js runs it).
const path = require('path');

const REPO = path.resolve(__dirname, '../..');

module.exports = {
    rootDir: __dirname,
    roots: [__dirname],
    testEnvironment: path.join(REPO, 'node_modules', 'jest-environment-jsdom'),
    transform: { '^.+\\.js$': [path.join(REPO, 'node_modules', 'babel-jest'), { configFile: path.join(REPO, 'babel.config.js') }] },
    moduleDirectories: ['node_modules', path.join(REPO, 'node_modules')],
    testMatch: ['**/play.test.js'],
    testTimeout: 30 * 60 * 1000,
};
