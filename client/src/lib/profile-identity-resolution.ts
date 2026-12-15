import {
  generateAutoUsername,
  getIdentityProvider,
  getProfileIdentityDefaults,
  hasCompleteProfileIdentity,
  hasConfirmedProfileIdentity,
  isCorrectableProfileCompletionStatus,
  USERNAME_PATTERN,
  type IdentityUserLike,
  type ProfileIdentity,
} from "./profile-identity";

export interface ResolvedProfileIdentityCore {
  complete: boolean;
  profile: ProfileIdentity | null;
  provider: ReturnType<typeof getIdentityProvider>;
  defaults: ReturnType<typeof getProfileIdentityDefaults>;
}

export class ProfileCompletionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ProfileCompletionError";
  }
}

export function allowsLegacyDnaIdentityBypass(
  dnaProfile: { requires_identity_customization?: boolean | null } | null,
): boolean {
  return Boolean(dnaProfile && dnaProfile.requires_identity_customization === false);
}

export async function resolveKnownProfileIdentity(
  user: IdentityUserLike,
  initialProfile: ProfileIdentity | null,
  completeProfile: (body: Record<string, unknown>) => Promise<ProfileIdentity>,
  options: { allowLegacyDnaBypass?: boolean } = {},
): Promise<ResolvedProfileIdentityCore> {
  let profile = initialProfile;
  const provider = getIdentityProvider(user);
  let defaults = getProfileIdentityDefaults(user, profile);

  if (hasConfirmedProfileIdentity(profile) || options.allowLegacyDnaBypass) {
    return { complete: true, profile, provider, defaults };
  }

  if (
    defaults.firstName
    && defaults.lastName
    && defaults.hasCanonicalUsername
    && hasCompleteProfileIdentity(profile)
  ) {
    try {
      profile = await completeProfile({ action: "confirm-existing" });
      defaults = getProfileIdentityDefaults(user, profile);
      return { complete: true, profile, provider, defaults };
    } catch (error) {
      if (
        !(error instanceof ProfileCompletionError)
        || !isCorrectableProfileCompletionStatus(error.status)
      ) throw error;
    }
  }

  if (defaults.firstName && defaults.lastName) {
    const preferredUsername =
      (defaults.hasCanonicalUsername || defaults.hasMetadataUsername) && USERNAME_PATTERN.test(defaults.username)
        ? defaults.username
        : generateAutoUsername(defaults.firstName, defaults.lastName, user.email);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const candidateUsername =
        attempt === 0
          ? preferredUsername
          : generateAutoUsername(defaults.firstName, defaults.lastName, user.email);
      try {
        profile = await completeProfile({
          first_name: defaults.firstName,
          last_name: defaults.lastName,
          username: candidateUsername,
          auto_username: true,
        });
        defaults = getProfileIdentityDefaults(user, profile);
        return { complete: true, profile, provider, defaults };
      } catch (error) {
        if (
          !(error instanceof ProfileCompletionError)
          || !isCorrectableProfileCompletionStatus(error.status)
        ) throw error;

        if (attempt === 0 && (error.status === 409 || error.status === 400)) {
          continue;
        }
        defaults = {
          ...defaults,
          missingUsername: true,
        };
      }
    }
  }

  return { complete: false, profile, provider, defaults };
}