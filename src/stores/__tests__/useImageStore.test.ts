import { describe, it, expect, beforeEach } from 'vitest';
import { useImageStore, buildCSSFilter } from '../useImageStore';

describe('useImageStore filter & undo/redo state', () => {
  beforeEach(() => {
    useImageStore.getState().reset();
  });

  it('tracks active image, filters, and undo/redo history', () => {
    const store = useImageStore.getState();
    store.setActiveImage('data:image/png;base64,abc');
    expect(useImageStore.getState().canUndo()).toBe(false);

    store.applyFilter({ id: 'brightness', type: 'brightness', value: 140, label: 'Brightness' });
    expect(useImageStore.getState().filters).toHaveLength(1);
    expect(useImageStore.getState().canUndo()).toBe(true);

    useImageStore.getState().undo();
    expect(useImageStore.getState().filters).toHaveLength(0);
    expect(useImageStore.getState().canRedo()).toBe(true);

    useImageStore.getState().redo();
    expect(useImageStore.getState().filters).toHaveLength(1);
  });

  it('builds valid CSS filter string', () => {
    const css = buildCSSFilter([
      { id: 'brightness', type: 'brightness', value: 120, label: 'Brightness' },
      { id: 'blur', type: 'blur', value: 2, label: 'Blur' },
    ]);
    expect(css).toBe('brightness(120%) blur(2px)');
  });
});
