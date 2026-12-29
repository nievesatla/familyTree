import { beforeEach, describe, expect, it } from 'vitest';
import { buildGraph } from '../lib/graph';
import { computeVisibility } from '../lib/kinship';
import { checkPlace } from '../lib/validation';
import { localBackend, resetTestData, sampleFamily, switchTestUser } from './localBackend';

describe('test-mode sample family', () => {
  const d = sampleFamily();
  const graph = buildGraph(Object.values(d.people), Object.values(d.relationships), Object.values(d.links), 'reyes');
  const viewFrom = (key: string) => computeVisibility(graph, graph.canonical(key)!);
  const kindIn = (vis: ReturnType<typeof viewFrom>, key: string) => vis.get(graph.canonical(key)!)?.kind;

  it('writes every sample place as City, Country or City, State, Country', () => {
    for (const p of Object.values(d.people)) expect(checkPlace(p.livedIn), `${p.firstName}: ${p.livedIn}`).toBeNull();
  });

  it("shows Jordan's window: 3rd cousin in, 4th cousin out", () => {
    const vis = viewFrom('reyes/jordan');
    expect(kindIn(vis, 'reyes/nora')).toBe('blood');
    expect(kindIn(vis, 'reyes/felix')).toBeUndefined();
    expect(kindIn(vis, 'reyes/antonio')).toBe('connector');
    expect(kindIn(vis, 'reyes/francisco')).toBeUndefined();
  });

  it("joins Maya's own tree through the accepted link", () => {
    const vis = viewFrom('reyes/jordan');
    expect(graph.canonical('reyes/maya')).toBe(graph.canonical('chen/maya'));
    expect(kindIn(vis, 'chen/maya')).toBe('partner');
    expect(kindIn(vis, 'chen/wei')).toBe('inlaw');
    expect(kindIn(vis, 'chen/henry')).toBe('inlaw');
    expect(kindIn(vis, 'chen/ben')).toBe('inlaw');
    expect(kindIn(vis, 'chen/kevin')).toBe('inlaw');
    expect(kindIn(vis, 'chen/amy')).toBe('connector');
    expect(kindIn(vis, 'chen/lily')).toBeUndefined();
  });

  it("gives Nora her own, different window", () => {
    const vis = viewFrom('reyes/nora');
    expect(kindIn(vis, 'reyes/jordan')?.toString()).toBe('blood');
    expect(kindIn(vis, 'reyes/sofia')).toBe('blood'); // 3rd cousin once removed
    expect(kindIn(vis, 'reyes/diego')).toBe('blood');
    expect(kindIn(vis, 'chen/ben')).toBeUndefined(); // Jordan's in-law, not Nora's
  });
});

describe('test-mode permissions', () => {
  beforeEach(() => resetTestData());

  it('lets an editor add people and stops a viewer', async () => {
    switchTestUser('jordan');
    const id = await localBackend.addPerson('reyes', { firstName: 'New', lastName: 'Baby', livedIn: '', isLiving: true }, 'jordan');
    expect(id).toBeTruthy();
    switchTestUser('nora');
    await expect(
      localBackend.addPerson('reyes', { firstName: 'X', lastName: 'Y', livedIn: '', isLiving: true }, 'nora'),
    ).rejects.toThrow(/editor/);
  });
});
