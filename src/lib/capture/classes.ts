import { STATE_NAMES, type CaptureNode, type StyleClass } from './types';

export function walkNodes(root: CaptureNode, visit: (node: CaptureNode) => void): void {
  visit(root);
  for (const child of root.children) {
    if (child.type === 'element') walkNodes(child.node, visit);
  }
}

const hasLook = (node: CaptureNode) =>
  Object.keys(node.styles).length > 0 || node.pseudo.length > 0 || Object.keys(node.states).length > 0;

/** Two nodes share a class only when styles, pseudo-elements and states are all identical. */
export function styleKey(node: CaptureNode): string {
  return JSON.stringify([node.styles, node.pseudo, STATE_NAMES.map((s) => node.states[s] ?? null)]);
}

/**
 * Sets className on every node. Classes are numbered c1, c2, … in first-use order across all
 * roots (sections), so numbering is shared and deterministic.
 */
export function assignStyleClasses(roots: readonly CaptureNode[]): StyleClass[] {
  const byKey = new Map<string, StyleClass>();
  const classes: StyleClass[] = [];
  roots.forEach((root, part) => {
    walkNodes(root, (node) => {
      if (!hasLook(node)) {
        node.className = '';
        return;
      }
      const key = styleKey(node);
      let cls = byKey.get(key);
      if (!cls) {
        cls = { name: `c${classes.length + 1}`, styles: node.styles, pseudo: node.pseudo, states: node.states, part, uses: 0 };
        byKey.set(key, cls);
        classes.push(cls);
      }
      cls.uses += 1;
      node.className = cls.name;
    });
  });
  return classes;
}
