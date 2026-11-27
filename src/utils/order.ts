interface OrderedItem {
  id: string;
  order: number;
}

export type MoveDirection = "up" | "down";

export function getOrderedItems<T extends OrderedItem>(
  items: readonly T[], belongsToParent: (item: T) => boolean,
): T[] {
  return items.filter(belongsToParent).toSorted((first, second) => first.order - second.order);
}

function applyOrder<T extends OrderedItem>(items: T[], siblings: T[]): T[] {
  const orders = new Map(siblings.map((item, index) => [item.id, index]));
  return items.map((item) => {
    const order = orders.get(item.id);
    return order === undefined || item.order === order ? item : { ...item, order };
  });
}

export function appendOrderedItem<T extends OrderedItem>(
  items: T[], belongsToParent: (item: T) => boolean, createItem: (order: number) => T,
): T[] {
  const siblings = getOrderedItems(items, belongsToParent);
  const item = createItem(siblings.length);
  return applyOrder([...items, item], [...siblings, item]);
}

export function removeOrderedItem<T extends OrderedItem>(
  items: T[], belongsToParent: (item: T) => boolean, id: string,
): T[] {
  const remaining = items.filter((item) => item.id !== id || !belongsToParent(item));
  return remaining.length === items.length
    ? items
    : applyOrder(remaining, getOrderedItems(remaining, belongsToParent));
}

export function moveOrderedItem<T extends OrderedItem>(
  items: T[], belongsToParent: (item: T) => boolean, id: string, direction: MoveDirection,
): T[] {
  const siblings = getOrderedItems(items, belongsToParent);
  const from = siblings.findIndex((item) => item.id === id);
  const to = from + (direction === "up" ? -1 : 1);
  if (from < 0 || to < 0 || to >= siblings.length) return items;

  [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
  return applyOrder(items, siblings);
}
