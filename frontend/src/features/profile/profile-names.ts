// Display names for profiles and which profiles each assistant may use.

import type { Module, Profile } from '../../services/api';

/** AyuMann always uses the person's own profile; AyuTann may also use authorised family. */
export function availableProfiles(profiles: Profile[], module: Module) {
  return profiles.filter(
    (profile) => profile.kind === 'self' || (module === 'tann' && profile.authorization?.granted),
  );
}
/** A readable label such as "Kavya (self)" or "Family member". */
export function profileName(profile?: Profile) {
  if (!profile) return 'Profile';
  const name = profile.details.name;
  const label =
    name && !['unknown', 'not_applicable', 'prefer_not_to_say'].includes(name) ? name : undefined;
  return profile.kind === 'self' ? (label ? label + ' (self)' : 'Self') : label || 'Family member';
}
