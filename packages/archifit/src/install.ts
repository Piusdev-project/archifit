// How to install the plugin. archifit.io shows these, and a test keeps the README files the same.

export const NODE_VERSION = '20.12';

export const INSTALL = [
  {
    agent: 'Claude Code',
    commands: [
      '/plugin marketplace add Piusdev-project/archifit',
      '/plugin install archifit@piusdev',
    ],
  },
  {
    agent: 'Codex',
    commands: [
      'codex plugin marketplace add Piusdev-project/archifit',
      'codex plugin add archifit@piusdev',
    ],
  },
];
