const path = require('path');

module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  testMatch: ['<rootDir>/functional/**/*.test.js', '<rootDir>/selenium/**/*.test.js'],
  modulePaths: [
    path.resolve(__dirname, 'node_modules'),
    path.resolve(__dirname, '../backend/node_modules'),
  ],
  testTimeout: 30000,
};
