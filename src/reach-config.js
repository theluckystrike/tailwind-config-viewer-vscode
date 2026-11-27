'use strict';
module.exports = {
  prefix: 'zovoTwview',
  triesKey: 'zovoTwview.proTrial',
  slot: '#protools',
  tools: [
    { id: 'auditTailwind', title: 'Audit Tailwind config performance', command: 'zovoTwview.auditTailwind' },
    { id: 'diffConfigs', title: 'Compare two Tailwind configs', command: 'zovoTwview.diffConfigs' },
    { id: 'exportDesignTokens', title: 'Export design token inventory', command: 'zovoTwview.exportDesignTokens' },
  ],
};
