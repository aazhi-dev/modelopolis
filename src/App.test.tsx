import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from './App';

describe('App', () => {
  it('renders the Modelopolis shell', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('Modelopolis');
  });
});
