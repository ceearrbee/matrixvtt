import { RuleTester } from 'eslint';
import rule from '../no-direct-modal-remove.js';

const tester = new RuleTester({ languageOptions: { ecmaVersion: 2022, sourceType: 'module' } });

tester.run('no-direct-modal-remove', rule, {
  valid: [
    // Non-modal ids - out of scope.
    `document.getElementById('toast')?.remove();`,
    // Going through the factory - the canonical fix.
    `ModalFactory.close('preview-modal');`,
    // Removing a non-getElementById expression.
    `someNode.remove();`,
    // A non-modal element held in a variable.
    `const t = document.getElementById('toast'); t.remove();`,
    `document.querySelector('.toast').remove();`,
  ],
  invalid: [
    ...[
      `const m = document.getElementById('preview-modal'); m.remove();`,
      `document.querySelector('#foo-modal').remove();`,
      `document.querySelector('.preview-modal')?.remove();`,
      `document.getElementById(\`\${id}-modal\`).remove();`,
      `document.body.removeChild(document.getElementById('foo-modal'));`,
      `const m = document.getElementById('foo-modal'); m.parentNode.removeChild(m);`,
      `document.getElementById('foo-modal').outerHTML = '';`,
    ].map((code) => ({ code, errors: [{ messageId: 'directRemove' }] })),
    {
      code: `document.getElementById('preview-modal').remove();`,
      errors: [{ messageId: 'directRemove' }],
    },
    {
      code: `document.getElementById('preview-modal')?.remove();`,
      errors: [{ messageId: 'directRemove' }],
    },
    {
      code: `document.getElementById('confirm-modal')?.remove();`,
      errors: [{ messageId: 'directRemove' }],
    },
  ],
});

tester.run('no-direct-modal-remove exempts the modal host', rule, {
  valid: [
    { code: `document.getElementById('preview-modal').remove();`, filename: '/repo/src/ui/modal-host.js' },
  ],
  invalid: [
    {
      code: `document.getElementById('preview-modal').remove();`,
      filename: '/repo/src/utils/modals.js',
      errors: [{ messageId: 'directRemove' }],
    },
  ],
});
