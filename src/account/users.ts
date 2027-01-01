/**
 * The users, kept in this browser only (there is no server, so it costs nothing).
 * A password is never kept: only a salted, slow fingerprint of it.
 */
const KEY = 'dragons-users';

type User = { salt: string; hash: string };

const read = (): Record<string, User> => JSON.parse(localStorage.getItem(KEY) ?? '{}');
const hex = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function fingerprint(password: string, salt: string): Promise<string> {
  const encode = (text: string) => new TextEncoder().encode(text);
  const key = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encode(salt), iterations: 100_000 }, key, 256));
}

/** Makes a new user, or says why not. */
export async function createUser(name: string, password: string, again: string): Promise<string | undefined> {
  if (name.length < 2) return 'שם משתמש צריך לפחות 2 אותיות';
  if (password.length < 4) return 'סיסמה צריכה לפחות 4 תווים';
  if (password !== again) return 'הסיסמאות לא זהות';
  if (Object.hasOwn(read(), name)) return 'השם הזה תפוס';
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await fingerprint(password, salt);
  localStorage.setItem(KEY, JSON.stringify({ ...read(), [name]: { salt, hash } }));
  return undefined;
}

/** Changes a user's name, and the password if one is written, or says why not. */
export async function updateUser(name: string, newName: string, password: string, again: string): Promise<string | undefined> {
  if (newName.length < 2) return 'שם משתמש צריך לפחות 2 אותיות';
  if (password && password.length < 4) return 'סיסמה צריכה לפחות 4 תווים';
  if (password !== again) return 'הסיסמאות לא זהות';
  if (newName !== name && Object.hasOwn(read(), newName)) return 'השם הזה תפוס';
  let user = read()[name]!;
  if (password) {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    user = { salt, hash: await fingerprint(password, salt) };
  }
  const users = read();
  delete users[name];
  localStorage.setItem(KEY, JSON.stringify({ ...users, [newName]: user }));
  return undefined;
}

export function deleteUser(name: string): void {
  const users = read();
  delete users[name];
  localStorage.setItem(KEY, JSON.stringify(users));
}

/** Checks a user who is already there, or says why not. */
export async function login(name: string, password: string): Promise<string | undefined> {
  const users = read();
  const user = Object.hasOwn(users, name) ? users[name] : undefined;
  if (!user || (await fingerprint(password, user.salt)) !== user.hash) return 'שם או סיסמה לא נכונים';
  return undefined;
}
