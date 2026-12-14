/**
 * Depolama dürüstlüğü — kayıtların nerede tutulduğunu anlatan TEK cümle kaynağı.
 *
 * Panel, profil ve günlük aynı cümleyi buradan alır; böylece demo modda
 * "bulutta saklanır" gibi yanlış ve birbiriyle çelişen ifadeler oluşmaz.
 */

export type StorageMode = 'demo' | 'local' | 'remote'

const NOTICES: Record<StorageMode, string> = {
  demo: 'Test sürümü · kayıtlar bu cihazda tutulur.',
  remote: 'Kayıtlar güvenli hesabında (Supabase) saklanır.',
  local: 'Kayıtlar yalnız bu cihazda tutulur.',
}

/** Demo bayrağı her zaman önceliklidir: demo modda veri buluta gitmez. */
export function storageMode(remote: boolean, demo: boolean): StorageMode {
  if (demo) return 'demo'
  return remote ? 'remote' : 'local'
}

export function storageNotice(mode: StorageMode): string {
  return NOTICES[mode]
}
