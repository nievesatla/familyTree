// @vitest-environment jsdom
// iPhone and iPad layouts and touch gestures, in test mode.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { resetTestData } from './data/localBackend';

/** Pretend to be a device of this width with a touch screen. */
function device(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*(\d+)px/.exec(query);
    const min = /min-width:\s*(\d+)px/.exec(query);
    let matches = true;
    if (max) matches &&= width <= Number(max[1]);
    if (min) matches &&= width >= Number(min[1]);
    if (query.includes('pointer: coarse')) matches = true;
    return { matches, media: query, addEventListener() {}, removeEventListener() {}, onchange: null } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

function renderApp() {
  return render(
    <AuthProvider>
      <App />
    </AuthProvider>,
  );
}

function tap(container: HTMLElement, personId: string) {
  const node = container.querySelector(`[data-person="${personId}"]`)!;
  const svg = container.querySelector('svg.canvas-svg')!;
  fireEvent.pointerDown(node, { pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 10 });
  fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'touch', clientX: 12, clientY: 11 });
}

const scaleOf = (container: HTMLElement) =>
  Number(/scale\(([\d.]+)\)/.exec(container.querySelector('svg.canvas-svg > g')!.getAttribute('transform')!)![1]);

afterEach(() => {
  cleanup();
  resetTestData();
});

describe('iPhone (390 x 844)', () => {
  it('opens person details as a bottom sheet that expands and swipes closed', async () => {
    device(390, 844);
    const { container } = renderApp();
    await screen.findByText(/You can see \d+ people/);
    expect(container.querySelector('.workspace')!.className).toContain('layout-phone');

    tap(container, 'reyes/clara');
    expect(await screen.findByText('Clara Vega')).toBeTruthy();
    const sheet = container.querySelector('.panel')!;
    expect(sheet.className).toContain('sheet');
    expect(sheet.className).not.toContain('expanded');

    const handle = screen.getByLabelText('Show more');
    fireEvent.pointerDown(handle, { pointerId: 2, clientY: 500 });
    fireEvent.pointerUp(handle, { pointerId: 2, clientY: 400 }); // swipe up
    expect(container.querySelector('.panel')!.className).toContain('expanded');

    const handle2 = screen.getByLabelText('Show less');
    fireEvent.pointerDown(handle2, { pointerId: 3, clientY: 300 });
    fireEvent.pointerUp(handle2, { pointerId: 3, clientY: 400 }); // swipe down: back to half
    fireEvent.pointerDown(screen.getByLabelText('Show more'), { pointerId: 4, clientY: 300 });
    fireEvent.pointerUp(screen.getByLabelText('Show more'), { pointerId: 4, clientY: 400 }); // swipe down again: close
    expect(container.querySelector('.panel')).toBeNull();
  });

  it('pinch zooms with two fingers and pans with one', async () => {
    device(390, 844);
    const { container } = renderApp();
    await screen.findByText(/You can see/);
    const svg = container.querySelector('svg.canvas-svg')!;
    const before = scaleOf(container);
    fireEvent.pointerDown(svg, { pointerId: 1, pointerType: 'touch', clientX: 150, clientY: 300 });
    fireEvent.pointerDown(svg, { pointerId: 2, pointerType: 'touch', clientX: 250, clientY: 300 });
    fireEvent.pointerMove(svg, { pointerId: 2, pointerType: 'touch', clientX: 350, clientY: 300 });
    fireEvent.pointerUp(svg, { pointerId: 2, pointerType: 'touch', clientX: 350, clientY: 300 });
    expect(scaleOf(container)).toBeGreaterThan(before);
    // The remaining finger keeps panning without the view jumping.
    fireEvent.pointerMove(svg, { pointerId: 1, pointerType: 'touch', clientX: 160, clientY: 300 });
    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'touch', clientX: 160, clientY: 300 });
    expect(container.querySelector('.panel')).toBeNull(); // a pinch is never a tap
  });

  it('zooms in on a double tap', async () => {
    device(390, 844);
    const { container } = renderApp();
    await screen.findByText(/You can see/);
    const svg = container.querySelector('svg.canvas-svg')!;
    const before = scaleOf(container);
    for (const id of [1, 2]) {
      fireEvent.pointerDown(svg, { pointerId: id, pointerType: 'touch', clientX: 200, clientY: 300 });
      fireEvent.pointerUp(svg, { pointerId: id, pointerType: 'touch', clientX: 200, clientY: 300 });
    }
    expect(scaleOf(container)).toBeGreaterThan(before);
  });
});

describe('iPad (1024 x 768, landscape)', () => {
  it('shows details beside the tree in a split view', async () => {
    device(1024, 768);
    const { container } = renderApp();
    await screen.findByText(/You can see/);
    tap(container, 'reyes/diego');
    expect(await screen.findByText('Diego Reyes')).toBeTruthy();
    expect(container.querySelector('.workspace')!.className).toMatch(/layout-tablet.*with-panel/);
    expect(container.querySelector('.panel')!.className).toContain('side');
  });
});

describe('iPad (768 x 1024, portrait)', () => {
  it('still uses the split view', async () => {
    device(768, 1024);
    const { container } = renderApp();
    await screen.findByText(/You can see/);
    tap(container, 'reyes/diego');
    await screen.findByText('Diego Reyes');
    expect(container.querySelector('.panel')!.className).toContain('side');
  });
});
