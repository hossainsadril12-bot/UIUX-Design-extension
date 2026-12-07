import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Overlay } from './Overlay';

const place = (el: Element, left: number, top: number, width: number, height: number) => {
  el.getBoundingClientRect = () =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Overlay', () => {
  it('shows the W × H label of the target element', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    place(el, 20, 10, 100.5, 40);
    render(<Overlay hovered={el} selected={null} measureTo={null} />);
    expect(screen.getByText('100.5 × 40')).toBeTruthy();
    expect(screen.queryAllByTestId('redline')).toHaveLength(0);
  });

  it('renders nothing without a target', () => {
    const { container } = render(<Overlay hovered={null} selected={null} measureTo={null} />);
    expect(container.textContent).toBe('');
  });

  it('draws sibling gap redlines for the selected element', () => {
    document.body.innerHTML = '<div><h2 id="a"></h2><button id="me"></button></div>';
    place(document.getElementById('a')!, 0, 0, 200, 40);
    place(document.getElementById('me')!, 0, 64, 200, 40);
    render(<Overlay hovered={null} selected={document.getElementById('me')} measureTo={null} />);
    expect(screen.getAllByTestId('redline')).toHaveLength(1);
    expect(screen.getByText('24')).toBeTruthy();
  });

  it('draws A-to-B redlines instead of sibling gaps while measuring', () => {
    document.body.innerHTML = '<div><h2 id="a"></h2><button id="me"></button></div><p id="b"></p>';
    place(document.getElementById('a')!, 0, 0, 200, 40);
    place(document.getElementById('me')!, 0, 64, 100, 50);
    place(document.getElementById('b')!, 140, 74, 60, 20);
    render(
      <Overlay hovered={null} selected={document.getElementById('me')} measureTo={document.getElementById('b')} />,
    );
    expect(screen.getAllByTestId('redline')).toHaveLength(1);
    expect(screen.getByText('40')).toBeTruthy();
    expect(screen.queryByText('24')).toBeNull();
  });

  it('recomputes sibling segments after the rect changes and editVersion bumps', () => {
    document.body.innerHTML = '<div><h2 id="a"></h2><button id="me"></button></div>';
    const me = document.getElementById('me')!;
    place(document.getElementById('a')!, 0, 0, 200, 40);
    place(me, 0, 64, 200, 40);
    const { rerender } = render(<Overlay hovered={null} selected={me} measureTo={null} editVersion={0} />);
    expect(screen.getByText('24')).toBeTruthy();
    place(me, 0, 80, 200, 40);
    rerender(<Overlay hovered={null} selected={me} measureTo={null} editVersion={1} />);
    expect(screen.getByText('40')).toBeTruthy();
    expect(screen.queryByText('24')).toBeNull();
  });
});
