import { extractPublicIdentifier, parseLocation, emptyProfile } from './mapper.js';

/**
 * Normalizes Voyager REST and GraphQL entity payloads into our canonical profile schema.
 * Handles both legacy Voyager profileView format and modern Dash normalized entities.
 *
 * @param {object} options
 * @param {string} options.sourceUrl
 * @param {object} options.voyagerData
 * @returns {object} Canonical profile schema
 */
export function mapVoyagerProfile({ sourceUrl, voyagerData }) {
  const profile = emptyProfile();
  profile.publicIdentifier = extractPublicIdentifier(sourceUrl);

  if (!voyagerData || typeof voyagerData !== 'object') {
    return profile;
  }

  // 1. Direct profile object (legacy /identity/profiles/:slug/profileView)
  const legacyProfile = voyagerData.profile || voyagerData.miniProfile || (voyagerData.firstName ? voyagerData : null);

  // 2. Dash entity list (/identity/dash/profiles normalized format)
  const included = Array.isArray(voyagerData.included) ? voyagerData.included : [];
  const profileEntity = included.find((e) => e.$type?.includes('identity.dash.profile.Profile') || e.$type?.includes('identity.profile.Profile')) || legacyProfile;

  if (profileEntity) {
    profile.firstName = profileEntity.firstName || profile.firstName;
    profile.lastName = profileEntity.lastName || profile.lastName;
    profile.headline = profileEntity.headline || profileEntity.occupation || profile.headline;
    profile.about = profileEntity.summary || profileEntity.about || profile.about;

    if (profile.firstName && profile.lastName) {
      profile.fullName = `${profile.firstName} ${profile.lastName}`.trim();
    } else if (profileEntity.fullName) {
      profile.fullName = profileEntity.fullName;
    }

    // Location
    const locName = profileEntity.locationName || profileEntity.geoLocationName || profileEntity.location?.name;
    if (locName) {
      profile.location = parseLocation(locName);
    }

    // Profile Picture
    const pic = profileEntity.profilePicture || profileEntity.picture || profileEntity.miniProfile?.picture;
    if (pic) {
      if (typeof pic === 'string') {
        profile.profilePictureUrl = pic;
      } else if (pic.displayImageReference?.vectorImage || pic.vectorImage) {
        const vi = pic.displayImageReference?.vectorImage || pic.vectorImage;
        const root = vi.rootUrl || '';
        const artifact = vi.artifacts?.[vi.artifacts.length - 1]?.fileIdentifyingUrlPathSegment || '';
        if (root && artifact) {
          profile.profilePictureUrl = `${root}${artifact}`;
        }
      }
    }
  }

  // 3. Experience / Positions
  const positionEntities = included.filter((e) => e.$type?.includes('Position') || e.$type?.includes('Experience'));
  const rawPositions = Array.isArray(voyagerData.positionView?.elements) ? voyagerData.positionView.elements : positionEntities;

  for (const pos of rawPositions) {
    const title = pos.title || pos.role || null;
    const companyName = pos.companyName || pos.company?.name || null;
    if (!title && !companyName) continue;

    const startYear = pos.timePeriod?.startDate?.year || pos.startDate?.year || null;
    const startMonth = pos.timePeriod?.startDate?.month || pos.startDate?.month || null;
    const endYear = pos.timePeriod?.endDate?.year || pos.endDate?.year || null;
    const endMonth = pos.timePeriod?.endDate?.month || pos.endDate?.month || null;

    const startDate = startYear ? (startMonth ? `${startYear}-${String(startMonth).padStart(2, '0')}` : String(startYear)) : null;
    const endDate = endYear ? (endMonth ? `${endYear}-${String(endMonth).padStart(2, '0')}` : String(endYear)) : (startDate ? 'Present' : null);
    const dateRange = startDate ? `${startDate} - ${endDate || 'Present'}` : null;

    profile.experience.push({
      title,
      companyName,
      companyLogoUrl: extractVoyagerImageUrl(pos.company?.logo || pos.companyLogo),
      employmentType: pos.employmentType || null,
      location: pos.locationName || pos.geoLocationName || null,
      startDate,
      endDate,
      dateRange,
      duration: null,
      description: pos.description || pos.summary || null
    });
  }

  // 4. Education
  const educationEntities = included.filter((e) => e.$type?.includes('Education'));
  const rawEducations = Array.isArray(voyagerData.educationView?.elements) ? voyagerData.educationView.elements : educationEntities;

  for (const edu of rawEducations) {
    const schoolName = edu.schoolName || edu.school?.name || null;
    const degreeName = edu.degreeName || edu.degree || null;
    if (!schoolName && !degreeName) continue;

    const startYear = edu.timePeriod?.startDate?.year || edu.startDate?.year || null;
    const endYear = edu.timePeriod?.endDate?.year || edu.endDate?.year || null;
    const startDate = startYear ? String(startYear) : null;
    const endDate = endYear ? String(endYear) : null;
    const dateRange = startDate ? `${startDate} - ${endDate || 'Present'}` : null;

    profile.education.push({
      schoolName,
      degreeName,
      fieldOfStudy: edu.fieldOfStudy || edu.fieldsOfStudy?.[0] || null,
      startDate,
      endDate,
      dateRange,
      grade: edu.grade || null,
      activities: edu.activities || null,
      description: edu.description || null,
      schoolLogoUrl: extractVoyagerImageUrl(edu.school?.logo || edu.schoolLogo)
    });
  }

  // 5. Skills
  const skillEntities = included.filter((e) => e.$type?.includes('Skill'));
  const rawSkills = Array.isArray(voyagerData.skillView?.elements) ? voyagerData.skillView.elements : skillEntities;

  const seenSkills = new Set();
  for (const s of rawSkills) {
    const name = s.name || s.skill?.name || (typeof s === 'string' ? s : null);
    if (!name || seenSkills.has(name.toLowerCase())) continue;
    seenSkills.add(name.toLowerCase());

    profile.skills.push({
      name: name.trim(),
      endorsementCount: typeof s.endorsementCount === 'number' ? s.endorsementCount : null
    });
  }

  // 6. Certifications
  const certEntities = included.filter((e) => e.$type?.includes('Certification'));
  const rawCerts = Array.isArray(voyagerData.certificationView?.elements) ? voyagerData.certificationView.elements : certEntities;

  for (const c of rawCerts) {
    const name = c.name || c.title || null;
    const authority = c.authority || c.issuingAuthority || c.company?.name || null;
    if (!name && !authority) continue;

    profile.certifications.push({
      name,
      authority,
      issueDate: c.timePeriod?.startDate?.year ? String(c.timePeriod.startDate.year) : null,
      expirationDate: c.timePeriod?.endDate?.year ? String(c.timePeriod.endDate.year) : null,
      credentialId: c.licenseNumber || c.credentialId || null,
      credentialUrl: c.url || c.credentialUrl || null,
      logoUrl: extractVoyagerImageUrl(c.company?.logo || c.logo)
    });
  }

  // 7. Languages
  const langEntities = included.filter((e) => e.$type?.includes('Language'));
  const rawLangs = Array.isArray(voyagerData.languageView?.elements) ? voyagerData.languageView.elements : langEntities;

  const seenLangs = new Set();
  for (const l of rawLangs) {
    const name = l.name || l.languageName || (typeof l === 'string' ? l : null);
    if (!name || seenLangs.has(name.toLowerCase())) continue;
    seenLangs.add(name.toLowerCase());

    profile.languages.push({
      name: name.trim(),
      proficiency: l.proficiency || null
    });
  }

  return profile;
}

function extractVoyagerImageUrl(imageObj) {
  if (!imageObj) return null;
  if (typeof imageObj === 'string') return imageObj;
  const vi = imageObj.vectorImage || imageObj.displayImageReference?.vectorImage;
  if (!vi) return null;
  const root = vi.rootUrl || '';
  const artifact = vi.artifacts?.[vi.artifacts.length - 1]?.fileIdentifyingUrlPathSegment || '';
  return root && artifact ? `${root}${artifact}` : null;
}
