// @vitest-environment jsdom
// Ownership: the preview dialog (D169): focus, Escape, publish, screen shapes, handing graphs to the frame, and the Preview button of the last step.
import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VisitorPreview } from '../../apps/web/components/admin/preview/VisitorPreview';
import { PreviewContext } from '../../apps/web/components/admin/preview/preview-context';
import { PREVIEW_CLOSE, PREVIEW_GRAPHS, PREVIEW_READY } from '../../apps/web/components/admin/preview/messages';
import { Finish } from '../../apps/web/components/admin/studio/Steps';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const onClose = vi.fn();
function Opener(props: Partial<React.ComponentProps<typeof VisitorPreview>>) {
  const [open, setOpen] = useState(false);
  return <><button type="button" onClick={() => setOpen(true)}>open</button>{open && <VisitorPreview floorId="01" language="en" {...props} onClose={() => { onClose(); setOpen(false); }} />}</>;
}
const open = (props: Partial<React.ComponentProps<typeof VisitorPreview>> = {}) => {
  const view = render(<Opener {...props} />);
  const opener = screen.getByRole('button', { name: 'open' });
  opener.focus(); fireEvent.click(opener);
  return { ...view, opener };
};
const frame = () => screen.getByTestId('preview-frame') as HTMLIFrameElement;
const say = (data: unknown, source = frame().contentWindow, origin = window.location.origin) => act(() => { window.dispatchEvent(new MessageEvent('message', { data, source, origin })); });

describe('preview dialog', () => {
  it('takes the focus, keeps the page behind out of reach, closes on Escape and gives the focus back', () => {
    const { opener, container } = open();
    expect(screen.getByRole('dialog', { name: 'Preview of everything not published yet' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('preview-back'));
    expect(container.inert).toBe(true);
    expect(screen.queryByTestId('preview-publish')).toBeNull();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.inert).toBeFalsy();
    expect(document.activeElement).toBe(opener);
  });

  it('draws the frame at the true size of the chosen shape and offers publish', () => {
    const onPublish = vi.fn();
    vi.stubGlobal('innerWidth', 820); vi.stubGlobal('innerHeight', 1180); // an upright window starts with the upright kiosk
    open({ onPublish });
    const size = () => [frame().getAttribute('width'), frame().getAttribute('height')];
    expect(size()).toEqual(['1080', '1920']);
    expect(frame().getAttribute('src')).toBe('/cms/preview?floor=01&shape=kiosk');
    fireEvent.click(screen.getByTestId('preview-shape-wide'));
    expect(size()).toEqual(['1920', '1080']);
    fireEvent.click(screen.getByTestId('preview-shape-phone'));
    expect(size()).toEqual(['390', '844']);
    expect(frame().getAttribute('src')).toContain('shape=phone');
    fireEvent.click(screen.getByTestId('preview-publish'));
    expect(onPublish).toHaveBeenCalledOnce();
  });

  it('hands the graphs only to its own frame on the same origin, and closes when the frame asks', () => {
    const graphs = { GF: { graph: { nodes: [] } } };
    onClose.mockClear();
    open({ graphs });
    const posted = vi.spyOn(frame().contentWindow!, 'postMessage').mockImplementation(() => {});
    say({ type: PREVIEW_READY }, window);
    say({ type: PREVIEW_READY }, frame().contentWindow, 'https://evil.example');
    say({ type: PREVIEW_CLOSE }, window);
    expect(posted).not.toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled();
    say({ type: PREVIEW_READY });
    expect(posted).toHaveBeenCalledWith({ type: PREVIEW_GRAPHS, graphs }, window.location.origin);
    say({ type: PREVIEW_CLOSE });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is offered in the last step once something changed, with the latest publish of the page', () => {
    const opened = vi.fn(); const first = vi.fn(); const second = vi.fn();
    const step = (unsaved: boolean, onPublish: () => void) => <PreviewContext.Provider value={opened}><Finish testid="t" say={en => en} changed={[]} unsaved={unsaved} unpublished={false} busy={false} onSave={() => {}} onPublish={onPublish} /></PreviewContext.Provider>;
    const view = render(step(false, first));
    expect(screen.queryByTestId('t-preview-open')).toBeNull();
    view.rerender(step(true, first));
    fireEvent.click(screen.getByTestId('t-preview-open'));
    view.rerender(step(true, second));
    opened.mock.calls[0][0].current();
    expect(second).toHaveBeenCalledOnce(); expect(first).not.toHaveBeenCalled();
  });
});
