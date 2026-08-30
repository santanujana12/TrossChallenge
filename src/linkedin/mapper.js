import { findNodes, collectTextStrings } from './flight-resolver.js';

/**
 * Creates a clean, empty normalized profile structure.
 */
export function emptyProfile() {
  return {
    firstName: null,
    lastName: null,
    fullName: null,
    publicIdentifier: null,
    headline: null,
    location: { country: null, region: null, city: null, displayName: null },
    about: null,
    profilePictureUrl: null,
    bannerPictureUrl: null,
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    languages: []
  };
}

/**
 * Parses vector image models or direct URL strings into a clean absolute image URL.
 */
export function extractImageUrl(imageNode) {
  if (!imageNode) return null;
  if (typeof imageNode === 'string' && (imageNode.startsWith('http://') || imageNode.startsWith('https://'))) {
    return imageNode;
  }

  // LinkedIn VectorArtifact format: { rootUrl: '...', artifacts: [{ fileIdentifyingUrlPath: '...' }] }
  if (typeof imageNode === 'object') {
    const vectorImage = imageNode.vectorImage || imageNode.image || imageNode;
    if (vectorImage && typeof vectorImage.rootUrl === 'string') {
      const root = vectorImage.rootUrl;
      const artifacts = Array.isArray(vectorImage.artifacts) ? vectorImage.artifacts : [];
      if (artifacts.length > 0) {
        // Choose the highest resolution artifact
        const sorted = [...artifacts].sort((a, b) => (b.width || 0) - (a.width || 0));
        const path = sorted[0].fileIdentifyingUrlPath || '';
        return root.endsWith('/') || path.startsWith('/') ? `${root}${path}` : `${root}/${path}`;
      }
      return root;
    }

    if (typeof vectorImage.url === 'string') return vectorImage.url;
    if (typeof vectorImage.src === 'string') return vectorImage.src;
  }

  return null;
}

/**
 * Parses a location string into structured city, region, country, and displayName.
 */
export function parseLocation(rawLocation) {
  if (!rawLocation || typeof rawLocation !== 'string') {
    return { country: null, region: null, city: null, displayName: null };
  }

  const clean = rawLocation.trim();
  if (!clean) {
    return { country: null, region: null, city: null, displayName: null };
  }

  const parts = clean.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1) {
    return { country: parts[0], region: null, city: null, displayName: clean };
  }
  if (parts.length === 2) {
    return { country: parts[1], region: parts[0], city: null, displayName: clean };
  }
  if (parts.length >= 3) {
    return {
      country: parts[parts.length - 1],
      region: parts[parts.length - 2],
      city: parts.slice(0, parts.length - 2).join(', '),
      displayName: clean
    };
  }

  return { country: null, region: null, city: null, displayName: clean };
}

/**
 * Parses date range text like "Jan 2020 - Present · 4 yrs 8 mos" or "2018 - 2022".
 */
export function parseDateRange(dateText) {
  if (!dateText || typeof dateText !== 'string') {
    return { startDate: null, endDate: null, dateRange: null, duration: null };
  }

  const clean = dateText.trim();
  const [rangePart, durationPart] = clean.split('·').map((s) => s.trim());
  let startDate = null;
  let endDate = null;
  let dateRange = rangePart || null;

  if (rangePart) {
    const dates = rangePart.split('-').map((d) => d.trim());
    if (dates.length >= 1) startDate = dates[0] || null;
    if (dates.length >= 2) endDate = dates[1] || null;
  }

  return {
    startDate,
    endDate,
    dateRange,
    duration: durationPart || null
  };
}

/**
 * Extracts publicIdentifier from a LinkedIn URL.
 */
export function extractPublicIdentifier(url) {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const inIdx = parts.indexOf('in');
    if (inIdx !== -1 && parts.length > inIdx + 1) {
      return parts[inIdx + 1];
    }
  } catch {
    // fallback
  }
  return null;
}

/**
 * Extracts top card identity information (name, headline, location, images, about).
 */
export function extractIdentityAndAbout(tree) {
  const result = {
    firstName: null,
    lastName: null,
    fullName: null,
    headline: null,
    location: { country: null, region: null, city: null, displayName: null },
    about: null,
    profilePictureUrl: null,
    bannerPictureUrl: null
  };

  if (!tree) return result;

  // Search for explicit profile top card models
  findNodes(tree, (node) => {
    if (!node || typeof node !== 'object') return false;

    // Direct name properties
    if (typeof node.firstName === 'string' && !result.firstName) result.firstName = node.firstName;
    if (typeof node.lastName === 'string' && !result.lastName) result.lastName = node.lastName;
    if (typeof node.fullName === 'string' && !result.fullName) result.fullName = node.fullName;
    if (typeof node.headline === 'string' && !result.headline) result.headline = node.headline;
    if (typeof node.summary === 'string' && !result.about) result.about = node.summary;
    if (typeof node.about === 'string' && !result.about) result.about = node.about;

    // Location parsing
    if (node.locationName && !result.location.displayName) {
      result.location = parseLocation(node.locationName);
    } else if (node.geoLocationName && !result.location.displayName) {
      result.location = parseLocation(node.geoLocationName);
    }

    // Image models
    if (node.profilePicture && !result.profilePictureUrl) {
      result.profilePictureUrl = extractImageUrl(node.profilePicture);
    }
    if (node.backgroundPicture && !result.bannerPictureUrl) {
      result.bannerPictureUrl = extractImageUrl(node.backgroundPicture);
    }

    // Synthesize fullName from firstName and lastName if both are present
    if (result.firstName && result.lastName && !result.fullName) {
      result.fullName = `${result.firstName} ${result.lastName}`;
    }

    // SDUI Top Card component patterns
    const ck = typeof node.componentKey === 'string' ? node.componentKey : '';
    if (ck.includes('profileCardsAboveActivity') || ck.includes('topCard')) {
      const texts = collectTextStrings(node);
      if (texts.length > 0 && !result.fullName && !result.firstName) {
        result.fullName = texts[0];
      }
      if (texts.length > 1 && !result.headline) {
        result.headline = texts[1];
      }
      if (texts.length > 2 && !result.location.displayName) {
        result.location = parseLocation(texts[2]);
      }
    }

    return false;
  });

  // Final synthesis pass
  if (result.firstName && result.lastName) {
    result.fullName = `${result.firstName} ${result.lastName}`;
  } else if (result.fullName && (!result.firstName || !result.lastName)) {
    const parts = result.fullName.trim().split(/\s+/);
    if (parts.length > 0 && !result.firstName) result.firstName = parts[0];
    if (parts.length > 1 && !result.lastName) result.lastName = parts.slice(1).join(' ');
  } else if (!result.fullName && (result.firstName || result.lastName)) {
    result.fullName = [result.firstName, result.lastName].filter(Boolean).join(' ');
  }

  return result;
}

/**
 * Extracts experience items from resolved Flight trees or SDUI models.
 */
export function extractExperience(tree) {
  const experiences = [];
  if (!tree) return experiences;

  findNodes(tree, (node) => {
    if (!node || typeof node !== 'object') return false;

    // Explicit experience model
    if (node.title && (node.companyName || node.company)) {
      const companyName = typeof node.companyName === 'string' ? node.companyName : (node.company?.name || null);
      const dates = parseDateRange(node.dateRange || node.timePeriod || `${node.startDate || ''} - ${node.endDate || ''}`);
      experiences.push({
        title: node.title || null,
        companyName,
        companyLogoUrl: extractImageUrl(node.companyLogo || node.logo),
        employmentType: node.employmentType || null,
        location: node.location || node.locationName || null,
        startDate: dates.startDate,
        endDate: dates.endDate,
        dateRange: dates.dateRange,
        duration: dates.duration || node.duration || null,
        description: node.description || null
      });
      return false;
    }

    // SDUI Experience list card
    const ck = typeof node.componentKey === 'string' ? node.componentKey : '';
    if (ck.includes('profileCardsExperienceOnly') || ck.includes('experience')) {
      const items = Array.isArray(node.components) ? node.components : (Array.isArray(node.elements) ? node.elements : []);
      for (const item of items) {
        const texts = collectTextStrings(item);
        if (texts.length >= 2) {
          const dates = texts.length >= 3 ? parseDateRange(texts[2]) : { startDate: null, endDate: null, dateRange: null, duration: null };
          experiences.push({
            title: texts[0] || null,
            companyName: texts[1] || null,
            companyLogoUrl: extractImageUrl(item),
            employmentType: null,
            location: texts[3] || null,
            startDate: dates.startDate,
            endDate: dates.endDate,
            dateRange: dates.dateRange,
            duration: dates.duration,
            description: texts.length > 4 ? texts.slice(4).join('\n') : null
          });
        }
      }
    }

    return false;
  });

  return deduplicateBy(experiences.filter((e) => e.title || e.companyName), (e) => `${e.title}|${e.companyName}|${e.startDate}`);
}

/**
 * Extracts education entries from resolved Flight trees.
 */
export function extractEducation(tree) {
  const educations = [];
  if (!tree) return educations;

  findNodes(tree, (node) => {
    if (!node || typeof node !== 'object') return false;

    if (node.schoolName || (node.school && typeof node.school === 'object' && typeof node.school.name === 'string')) {
      const schoolName = typeof node.schoolName === 'string' ? node.schoolName : (node.school?.name || null);
      const dates = parseDateRange(node.dateRange || node.timePeriod || `${node.startDate || ''} - ${node.endDate || ''}`);
      educations.push({
        schoolName,
        degreeName: node.degreeName || node.degree || null,
        fieldOfStudy: node.fieldOfStudy || null,
        startDate: dates.startDate,
        endDate: dates.endDate,
        dateRange: dates.dateRange,
        grade: node.grade || null,
        activities: node.activities || null,
        description: node.description || null,
        schoolLogoUrl: extractImageUrl(node.schoolLogo || node.logo)
      });
      return false;
    }

    const ck = typeof node.componentKey === 'string' ? node.componentKey : '';
    if (ck.includes('education') || (typeof node.title === 'string' && node.title.toLowerCase().includes('education'))) {
      const items = Array.isArray(node.components) ? node.components : (Array.isArray(node.elements) ? node.elements : []);
      for (const item of items) {
        const texts = collectTextStrings(item);
        if (texts.length >= 1) {
          const dates = texts.length >= 3 ? parseDateRange(texts[2]) : { startDate: null, endDate: null, dateRange: null };
          educations.push({
            schoolName: texts[0] || null,
            degreeName: texts[1] || null,
            fieldOfStudy: null,
            startDate: dates.startDate,
            endDate: dates.endDate,
            dateRange: dates.dateRange,
            grade: null,
            activities: null,
            description: texts.length > 3 ? texts.slice(3).join('\n') : null,
            schoolLogoUrl: extractImageUrl(item)
          });
        }
      }
    }

    return false;
  });

  return deduplicateBy(educations.filter((e) => e.schoolName || e.degreeName), (e) => `${e.schoolName}|${e.degreeName}`);
}

/**
 * Extracts skills from resolved Flight trees.
 */
export function extractSkills(tree) {
  const skills = [];
  const seen = new Set();
  if (!tree) return skills;

  findNodes(tree, (node) => {
    if (!node || typeof node !== 'object') return false;

    if (typeof node.skillName === 'string' || (node.skill && typeof node.skill === 'object' && typeof node.skill.name === 'string')) {
      const name = String(node.skillName || node.skill?.name || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        skills.push({
          name,
          endorsementCount: typeof node.endorsementCount === 'number' ? node.endorsementCount : null
        });
      }
      return false;
    }

    const ck = typeof node.componentKey === 'string' ? node.componentKey : '';
    if (ck.includes('skills') || (typeof node.title === 'string' && node.title.toLowerCase() === 'skills')) {
      const items = Array.isArray(node.components) ? node.components : (Array.isArray(node.elements) ? node.elements : []);
      for (const item of items) {
        const texts = collectTextStrings(item);
        if (texts.length > 0) {
          const name = texts[0];
          if (!seen.has(name.toLowerCase())) {
            seen.add(name.toLowerCase());
            let endorsementCount = null;
            if (texts[1] && /\d+/.test(texts[1])) {
              const match = /(\d+)/.exec(texts[1]);
              if (match) endorsementCount = parseInt(match[1], 10);
            }
            skills.push({ name, endorsementCount });
          }
        }
      }
    }

    return false;
  });

  return deduplicateBy(skills, (s) => s.name?.toLowerCase());
}

/**
 * Extracts certifications from resolved Flight trees.
 */
export function extractCertifications(tree) {
  const certifications = [];
  if (!tree) return certifications;

  findNodes(tree, (node) => {
    if (!node || typeof node !== 'object') return false;

    if ((node.name || node.title) && (node.authority || node.issuingAuthority || node.issuer)) {
      certifications.push({
        name: node.name || node.title || null,
        authority: node.authority || node.issuingAuthority || node.issuer || null,
        issueDate: node.issueDate || null,
        expirationDate: node.expirationDate || null,
        credentialId: node.credentialId || null,
        credentialUrl: node.credentialUrl || node.url || null,
        logoUrl: extractImageUrl(node.logo || node.companyLogo)
      });
      return false;
    }

    const ck = typeof node.componentKey === 'string' ? node.componentKey : '';
    if (ck.includes('certifications') || (typeof node.title === 'string' && node.title.toLowerCase().includes('certifications'))) {
      const items = Array.isArray(node.components) ? node.components : (Array.isArray(node.elements) ? node.elements : []);
      for (const item of items) {
        const texts = collectTextStrings(item);
        if (texts.length >= 2) {
          certifications.push({
            name: texts[0] || null,
            authority: texts[1] || null,
            issueDate: texts[2] || null,
            expirationDate: null,
            credentialId: texts[3] || null,
            credentialUrl: null,
            logoUrl: extractImageUrl(item)
          });
        }
      }
    }

    return false;
  });

  return deduplicateBy(certifications.filter((c) => c.name || c.authority), (c) => `${c.name}|${c.authority}`);
}

/**
 * Extracts languages from resolved Flight trees.
 */
export function extractLanguages(tree) {
  const languages = [];
  const seen = new Set();
  if (!tree) return languages;

  findNodes(tree, (node) => {
    if (!node || typeof node !== 'object') return false;

    if (node.language || node.languageName) {
      const name = String(node.languageName || node.language?.name || node.name || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        languages.push({
          name,
          proficiency: node.proficiency || null
        });
      }
      return false;
    }

    const ck = typeof node.componentKey === 'string' ? node.componentKey : '';
    if (ck.includes('languages') || (typeof node.title === 'string' && node.title.toLowerCase() === 'languages')) {
      const items = Array.isArray(node.components) ? node.components : (Array.isArray(node.elements) ? node.elements : []);
      for (const item of items) {
        const texts = collectTextStrings(item);
        if (texts.length > 0) {
          const name = texts[0];
          if (!seen.has(name.toLowerCase())) {
            seen.add(name.toLowerCase());
            languages.push({
              name,
              proficiency: texts[1] || null
            });
          }
        }
      }
    }

    return false;
  });

  return deduplicateBy(languages, (l) => l.name?.toLowerCase());
}

/**
 * Merges structured data extracted from multiple resolved Flight trees and/or in-page evaluation.
 */
export function mapLinkedInProfile({ sourceUrl, resolvedTrees = [], pageData = null }) {
  const profile = emptyProfile();
  profile.publicIdentifier = extractPublicIdentifier(sourceUrl);

  // If in-page evaluated data is present, apply baseline
  if (pageData && typeof pageData === 'object') {
    if (pageData.fullName) profile.fullName = pageData.fullName;
    if (pageData.firstName) profile.firstName = pageData.firstName;
    if (pageData.lastName) profile.lastName = pageData.lastName;
    if (pageData.headline) profile.headline = pageData.headline;
    if (pageData.about) profile.about = pageData.about;
    if (pageData.location) profile.location = parseLocation(pageData.location);
    if (pageData.profilePictureUrl) profile.profilePictureUrl = pageData.profilePictureUrl;
    if (pageData.bannerPictureUrl) profile.bannerPictureUrl = pageData.bannerPictureUrl;
    if (Array.isArray(pageData.experience)) profile.experience.push(...pageData.experience);
    if (Array.isArray(pageData.education)) profile.education.push(...pageData.education);
    if (Array.isArray(pageData.skills)) profile.skills.push(...pageData.skills);
    if (Array.isArray(pageData.certifications)) profile.certifications.push(...pageData.certifications);
    if (Array.isArray(pageData.languages)) profile.languages.push(...pageData.languages);
  }

  // Iterate over all resolved Flight trees and map fields
  for (const tree of resolvedTrees) {
    const identity = extractIdentityAndAbout(tree);
    if (identity.fullName && !profile.fullName) profile.fullName = identity.fullName;
    if (identity.firstName && !profile.firstName) profile.firstName = identity.firstName;
    if (identity.lastName && !profile.lastName) profile.lastName = identity.lastName;
    if (identity.headline && !profile.headline) profile.headline = identity.headline;
    if (identity.about && !profile.about) profile.about = identity.about;
    if (identity.location.displayName && !profile.location.displayName) profile.location = identity.location;
    if (identity.profilePictureUrl && !profile.profilePictureUrl) profile.profilePictureUrl = identity.profilePictureUrl;
    if (identity.bannerPictureUrl && !profile.bannerPictureUrl) profile.bannerPictureUrl = identity.bannerPictureUrl;

    const exp = extractExperience(tree);
    if (exp.length > 0) profile.experience.push(...exp);

    const edu = extractEducation(tree);
    if (edu.length > 0) profile.education.push(...edu);

    const sk = extractSkills(tree);
    if (sk.length > 0) profile.skills.push(...sk);

    const cert = extractCertifications(tree);
    if (cert.length > 0) profile.certifications.push(...cert);

    const lang = extractLanguages(tree);
    if (lang.length > 0) profile.languages.push(...lang);
  }

  // Deduplicate array collections
  profile.experience = deduplicateBy(profile.experience, (e) => `${e.title}|${e.companyName}|${e.startDate}`);
  profile.education = deduplicateBy(profile.education, (e) => `${e.schoolName}|${e.degreeName}`);
  profile.skills = deduplicateBy(profile.skills, (s) => s.name?.toLowerCase());
  profile.certifications = deduplicateBy(profile.certifications, (c) => `${c.name}|${c.authority}`);
  profile.languages = deduplicateBy(profile.languages, (l) => l.name?.toLowerCase());

  // Ensure firstName / lastName consistency
  if (profile.fullName && (!profile.firstName || !profile.lastName)) {
    const parts = profile.fullName.trim().split(/\s+/);
    if (parts.length > 0 && !profile.firstName) profile.firstName = parts[0];
    if (parts.length > 1 && !profile.lastName) profile.lastName = parts.slice(1).join(' ');
  } else if (!profile.fullName && (profile.firstName || profile.lastName)) {
    profile.fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ');
  }

  return profile;
}

function deduplicateBy(array, keyFn) {
  const seen = new Set();
  const result = [];
  for (const item of array) {
    const key = keyFn(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}
