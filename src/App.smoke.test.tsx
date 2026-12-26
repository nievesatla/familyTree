// @vitest-environment jsdom
// Renders the whole app in test mode (no Firebase) to catch runtime errors.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { resetTestData, switchTestUser } from './data/localBackend';

afterEach(() => {
  cleanup();
  resetTestData();
});

describe('app in test mode', () => {
  it('opens on My family with the sample family, no sign-in', async () => {
    render(
      <AuthProvider>
        <App />
      </AuthProvider>,
    );
    expect(await screen.findByText(/Test mode/)).toBeTruthy();
    expect(screen.getByText(/You can see \d+ people/)).toBeTruthy();
    expect(screen.getAllByText('Nora').length).toBeGreaterThan(0); // 3rd cousin
    expect(screen.queryByText('Félix')).toBeNull(); // 4th cousin, hidden
  });

  it('opens a person and shows their details', async () => {
    const { container } = render(
      <AuthProvider>
        <App />
      </AuthProvider>,
    );
    await screen.findByText(/You can see/);
    const node = container.querySelector('[data-person="reyes/diego"]')!;
    const svg = container.querySelector('svg.canvas-svg')!;
    svg.setPointerCapture = () => {};
    fireEvent.pointerDown(node, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(await screen.findByText('Diego Reyes')).toBeTruthy();
    expect(screen.getAllByText('1st cousin').length).toBeGreaterThan(1); // canvas and panel
    expect(screen.getByText('Edit')).toBeTruthy();
  });

  it("switching user changes the window", async () => {
    render(
      <AuthProvider>
        <App />
      </AuthProvider>,
    );
    await screen.findByText(/You can see/);
    act(() => switchTestUser('nora'));
    expect((await screen.findAllByText('Nora Luna')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Ben')).toBeNull(); // Jordan's brother-in-law
  });
});
