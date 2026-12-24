import type {
  AssociationEnd,
  Multiplicity,
  UmlAttribute,
  UmlMembers,
  UmlOperation,
  UmlVisibility,
} from '@/types/playground';

export const UML_VISIBILITIES: ReadonlyArray<UmlVisibility> = ['+', '-', '#', '~'];

export function emptyMembers(): UmlMembers {
  return { attributes: [], operations: [] };
}

const MULTIPLICITY = /^(\d+|\*)(?:\.\.(\d+|\*))?$/;

export function parseMultiplicity(raw: string): Multiplicity | null {
  const text = raw.trim();
  const match = MULTIPLICITY.exec(text);
  if (!match) return null;
  const [, lower, upper] = match;
  if (upper === undefined) return text as Multiplicity;
  if (lower === '*') return null;
  if (upper !== '*' && Number(upper) < Number(lower)) return null;
  return text as Multiplicity;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const visibilityOf = (v: unknown): UmlVisibility =>
  UML_VISIBILITIES.includes(v as UmlVisibility) ? (v as UmlVisibility) : '+';

function parseAttribute(raw: unknown): UmlAttribute | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null;
  return {
    visibility: visibilityOf(raw.visibility),
    name: raw.name,
    type: str(raw.type),
    isStatic: raw.isStatic === true,
  };
}

function parseOperation(raw: unknown): UmlOperation | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null;
  return {
    visibility: visibilityOf(raw.visibility),
    name: raw.name,
    params: str(raw.params),
    returnType: str(raw.returnType),
    isStatic: raw.isStatic === true,
    isAbstract: raw.isAbstract === true,
  };
}

export function parseMembers(raw: unknown): UmlMembers {
  if (!isRecord(raw)) return emptyMembers();
  const list = <T>(v: unknown, parse: (x: unknown) => T | null): T[] =>
    Array.isArray(v) ? v.flatMap((x) => parse(x) ?? []) : [];
  return {
    attributes: list(raw.attributes, parseAttribute),
    operations: list(raw.operations, parseOperation),
  };
}

export function parseAssociationEnd(raw: unknown): AssociationEnd | undefined {
  if (!isRecord(raw)) return undefined;
  const multiplicity =
    typeof raw.multiplicity === 'string' ? parseMultiplicity(raw.multiplicity) : null;
  const role = typeof raw.role === 'string' ? raw.role.trim() : '';
  if (!multiplicity && !role) return undefined;
  return { ...(multiplicity ? { multiplicity } : {}), ...(role ? { role } : {}) };
}

export function formatAttribute(a: UmlAttribute): string {
  return `${a.visibility} ${a.name}${a.type ? `: ${a.type}` : ''}`;
}

export function formatOperation(o: UmlOperation): string {
  return `${o.visibility} ${o.name}(${o.params})${o.returnType ? `: ${o.returnType}` : ''}`;
}
