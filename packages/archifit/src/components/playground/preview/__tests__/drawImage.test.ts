import { copyOrSave } from '../drawImage';

// A clipboard that behaves like the browser: it waits for the data it was given.
class Item {
  constructor(readonly data: Record<string, Promise<Blob>>) {}
}
const PNG = new Blob(['png'], { type: 'image/png' });

let saved: string[];
beforeEach(() => {
  saved = [];
  vi.stubGlobal('ClipboardItem', Item);
  vi.stubGlobal('document', {
    createElement: () => ({
      download: '',
      click() {
        saved.push(this.download);
      },
    }),
  });
});
afterEach(() => vi.unstubAllGlobals());

const clipboard = (write: (items: Item[]) => Promise<void>) =>
  vi.stubGlobal('navigator', { clipboard: { write } });

describe('copyOrSave', () => {
  it('starts the copy before the image is ready, since Safari allows it only then', async () => {
    let copied: Blob | undefined;
    let started = false;
    clipboard(async ([item]) => {
      started = true;
      copied = await item!.data['image/png'];
    });
    let finish!: (blob: Blob) => void;
    const result = copyOrSave('image/png', new Promise((r) => (finish = r)), 'a.png');
    expect(started).toBe(true);
    finish(PNG);
    expect(await result).toBe('copied');
    expect(copied).toBe(PNG);
    expect(saved).toEqual([]);
  });

  it('saves a file where the browser blocks the copy', async () => {
    clipboard(() => Promise.reject(new Error('blocked')));
    expect(await copyOrSave('image/png', Promise.resolve(PNG), 'a.png')).toBe('saved');
    expect(saved).toEqual(['a.png']);
  });

  it('saves a file where the browser cannot copy at all', async () => {
    vi.stubGlobal('navigator', {});
    expect(await copyOrSave('image/png', Promise.resolve(PNG), 'a.png')).toBe('saved');
  });

  it('fails when the image could not be drawn', async () => {
    clipboard(async ([item]) => void (await item!.data['image/png']));
    const failed = Promise.reject(new Error('no image'));
    await expect(copyOrSave('image/png', failed, 'a.png')).rejects.toThrow('no image');
    expect(saved).toEqual([]);
  });
});
