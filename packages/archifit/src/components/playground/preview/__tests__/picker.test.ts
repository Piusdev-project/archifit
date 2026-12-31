// @vitest-environment happy-dom

import type { GraphNode } from '@/types/playground';
import { parseSnapshot } from '@/utils/playground/persistence';
import { pickParts } from '@/utils/playground/selection';

import { attachPicker, type Picker } from '../picker';

const node = (id: string) =>
  ({
    id,
    position: { x: 0, y: 0 },
    data: { catalogId: 'backend:service', domain: 'backend', label: id, tags: [] },
  }) as unknown as GraphNode;

describe('copying from the page', () => {
  const pickers: Picker[] = [];

  function show(...ids: string[]) {
    const canvas = document.body.appendChild(document.createElement('div'));
    canvas.innerHTML =
      '<div class="react-flow"><div class="react-flow__viewport">' +
      ids.map((id) => `<div class="react-flow__node" data-id="${id}"></div>`).join('') +
      '</div></div>';
    const diagram = { nodes: ids.map(node), edges: [], frames: [] };
    const parts = pickParts(diagram.nodes, [], []);
    const picker = attachPicker({ canvas, diagram, parts, locale: 'en', onPick: () => {} });
    pickers.push(picker);
    return { canvas, picker };
  }

  const press = (el: Element) =>
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));

  // What a copy command puts on the clipboard. null when it is left to the browser.
  function copy() {
    const clipboardData = new DataTransfer();
    const e = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData });
    (document.activeElement ?? document.body).dispatchEvent(e);
    if (!e.defaultPrevented) return null;
    return parseSnapshot(JSON.parse(clipboardData.getData('text/plain'))).nodes.map((n) => n.id);
  }

  beforeEach(() => {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        a = 1;
        e = 0;
        f = 0;
      }
    );
    document.body.innerHTML = '<header><button>Theme</button><input /></header><h1>Title</h1>';
  });
  afterEach(() => {
    pickers.splice(0).forEach((p) => p.detach());
    getSelection()!.removeAllRanges();
    vi.unstubAllGlobals();
  });

  it('takes the picked parts, or the whole diagram after a press on it', () => {
    const { canvas, picker } = show('a', 'b');
    press(canvas);
    expect(copy()).toEqual(['a', 'b']);
    picker.select(['b']);
    expect(copy()).toEqual(['b']);
  });

  it('takes the picked parts after a press outside, but not the whole diagram', () => {
    const { canvas, picker } = show('a', 'b');
    picker.select(['a']);
    press(document.querySelector('h1')!);
    expect(copy()).toEqual(['a']);
    picker.select([]);
    expect(copy()).toBeNull();
    press(canvas);
    expect(copy()).toEqual(['a', 'b']);
  });

  it('leaves a page that was not used yet to the browser', () => {
    show('a');
    expect(copy()).toBeNull();
  });

  it('takes the picked parts while a button has focus, but not the whole diagram', () => {
    const { canvas, picker } = show('a', 'b');
    press(canvas);
    expect(copy()).toEqual(['a', 'b']);
    document.querySelector('button')!.focus();
    expect(copy()).toBeNull();
    picker.select(['a']);
    expect(copy()).toEqual(['a']);
  });

  it('leaves the copy to the browser while a text box has focus', () => {
    const { picker } = show('a');
    picker.select(['a']);
    expect(copy()).toEqual(['a']);
    document.querySelector('input')!.focus();
    expect(copy()).toBeNull();
  });

  it('leaves selected text to the browser', () => {
    const { picker } = show('a');
    picker.select(['a']);
    expect(copy()).toEqual(['a']);
    getSelection()!.selectAllChildren(document.querySelector('h1')!);
    expect(copy()).toBeNull();
  });

  it('takes from the diagram used last when a page has two', () => {
    const one = show('a');
    const two = show('b');
    one.picker.select(['a']);
    two.picker.select(['b']);
    expect(copy()).toEqual(['b']);
    press(one.canvas);
    expect(copy()).toEqual(['a']);
    one.picker.detach();
    press(two.canvas);
    expect(copy()).toEqual(['b']);
  });

  it('selects all parts only in the diagram used last', () => {
    const one = show('a');
    const two = show('b');
    press(one.canvas);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', metaKey: true }));
    const hint = ({ canvas }: typeof one) => canvas.querySelector<HTMLElement>('[role=status]')!;
    expect(hint(one).hidden).toBe(false);
    expect(hint(two).hidden).toBe(true);
  });
});
