import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, waitFor, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import ReadingForm from './ReadingForm.jsx';

// jsdom lacks the native dialog method. Expose the dialog to accessibility queries.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};

const reading = { id: 7, date: '2026-10-15', slot: 'after_lunch', value: 135 };

function setup(action = {}) {
  const user = userEvent.setup();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const callbacks = { onClose: vi.fn(), onSaved: vi.fn(), onExpired: vi.fn() };
  render(<ReadingForm date={reading.date}
    action={{ slot: reading.slot, label: 'After lunch', ...action }} {...callbacks} />);
  return { user, fetch, ...callbacks };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('inline entry blocks missing and fractional values, then saves a corrected reading', async () => {
  const { user, fetch, onSaved } = setup();
  fetch.mockResolvedValue(Response.json({ ...reading, value: 40 }, { status: 201 }));
  const input = screen.getByRole('spinbutton', { name: /after lunch/i });
  const save = screen.getByRole('button', { name: 'Save' });
  expect(input).toHaveFocus();
  await user.click(save);
  expect(screen.getByRole('alert')).toHaveTextContent('Please enter a glucose value.');
  await user.type(input, '120.5');
  await user.click(save);
  expect(screen.getByRole('alert')).toHaveTextContent(/whole number/);
  expect(fetch).not.toHaveBeenCalled();

  await user.clear(input);
  await user.type(input, '40{Enter}');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith('/api/readings', expect.objectContaining({
    method: 'POST', headers: { 'Content-Type': 'application/json' }
  }));
  expect(JSON.parse(fetch.mock.lastCall[1].body)).toEqual({ date: '2026-10-15', slot: 'after_lunch', value: 40 });
  expect(onSaved).toHaveBeenCalledTimes(1);
});

test('editing preserves the slot and date and lets the user retry a rejected update', async () => {
  const { user, fetch, onSaved } = setup({ reading });
  const dialog = screen.getByRole('dialog', { name: 'Edit reading' });
  expect(dialog).toHaveAccessibleDescription('After lunch · 15 Oct 2026');
  expect(dialog.querySelectorAll('input, select')).toHaveLength(1);
  const input = screen.getByRole('spinbutton');
  expect(input).toHaveValue(135);
  const save = screen.getByRole('button', { name: 'Save changes' });
  fetch.mockResolvedValueOnce(new Response('Service unavailable', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ...reading, value: 142 }));

  await user.clear(input);
  await user.type(input, '142');
  await user.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach Sweety. Please try again.');
  expect(input).toHaveValue(142);
  expect(onSaved).not.toHaveBeenCalled();
  await user.click(save);
  expect(fetch).toHaveBeenLastCalledWith('/api/readings/7', expect.objectContaining({ method: 'PUT' }));
  expect(JSON.parse(fetch.mock.lastCall[1].body)).toEqual({
    date: '2026-10-15', slot: 'after_lunch', value: 142
  });
  expect(onSaved).toHaveBeenCalledTimes(1);
});

test('cancel closes the delete confirmation without sending a request', async () => {
  const { user, fetch, onClose } = setup({ reading, deleting: true });
  const dialog = screen.getByRole('dialog', { name: 'Delete reading?' });
  expect(dialog).toHaveTextContent('135 mg/dl');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
});

test('a pending deletion cannot be dismissed or submitted twice and accepts a 204 response', async () => {
  const { user, fetch, onSaved, onClose } = setup({ reading, deleting: true });
  const pending = Promise.withResolvers();
  fetch.mockReturnValue(pending.promise);
  const remove = screen.getByRole('button', { name: 'Delete' });
  await user.click(remove);
  expect(remove).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  const dismissAllowed = fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(dismissAllowed).toBe(false);
  expect(onClose).not.toHaveBeenCalled();
  expect(onSaved).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/readings/7', { method: 'DELETE' });
  pending.resolve(new Response(null, { status: 204 }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
});

test('an expired session returns control to authentication without reporting success', async () => {
  const { user, fetch, onSaved, onExpired } = setup({ reading });
  fetch.mockResolvedValue(Response.json({ error: 'Please log in.' }, { status: 401 }));
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(onExpired).toHaveBeenCalledWith(null);
  expect(onSaved).not.toHaveBeenCalled();
});
