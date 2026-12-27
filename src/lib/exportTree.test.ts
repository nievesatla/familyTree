// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildTreeSvg, exportFileName } from './exportTree';

describe('tree export', () => {
  it('names files by date', () => {
    expect(exportFileName('png', new Date(2026, 11, 6))).toBe('family-tree-2026-12-06.png');
  });

  it('builds a standalone SVG with the title, people and legend, nobody selected', async () => {
    document.body.innerHTML = `
      <svg class="canvas-svg"><g transform="translate(40,40) scale(0.5)">
        <path class="edge edge-partner" d="M0,0 L10,0"/>
        <g class="person kind-self living selected" data-person="a"><rect width="10" height="10"/><text class="name">Jordan</text></g>
        <g class="person kind-blood deceased" data-person="b"><rect width="10" height="10"/><text class="name">Rafael</text></g>
      </g></svg>`;
    const svg = document.querySelector('svg')!;
    const out = await buildTreeSvg(svg, { title: "Jordan Reyes's family tree", subtitle: '2 people' });
    expect(out.svg.match(/xmlns="http:\/\/www.w3.org\/2000\/svg"/g)).toHaveLength(1);
    expect(out.svg).toContain("Jordan Reyes's family tree");
    // A browser's image decoder only takes well-formed XML.
    const parsed = new DOMParser().parseFromString(out.svg, 'image/svg+xml');
    expect(parsed.querySelector('parsererror')).toBeNull();
    expect(out.svg).toContain('Rafael');
    expect(out.svg).toContain('>You<');
    expect(out.svg).toContain('Spouse');
    expect(out.svg).toContain('Deceased');
    expect(out.svg).not.toContain('class="');
    // The live selection is left as it was.
    expect(svg.querySelector('.selected')).toBeTruthy();
  });
});
