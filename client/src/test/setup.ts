import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The first render of a test file also loads the whole app, which can take over the default one
// second on a busy machine.
configure({ asyncUtilTimeout: 5_000 });

// jsdom has <dialog> but not its methods. This opens and closes it; the focus handling and the
// Escape key are the browser's own and are not covered by these tests.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};

afterEach(() => {
  cleanup();
});
