import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyProfile,
  extractCertifications,
  extractEducation,
  extractExperience,
  extractIdentityAndAbout,
  extractImageUrl,
  extractLanguages,
  extractPublicIdentifier,
  extractSkills,
  mapLinkedInProfile,
  parseDateRange,
  parseLocation
} from '../src/linkedin/mapper.js';

test('emptyProfile provides null defaults for scalars and empty arrays for lists', () => {
  const empty = emptyProfile();
  assert.equal(empty.firstName, null);
  assert.equal(empty.lastName, null);
  assert.equal(empty.fullName, null);
  assert.equal(empty.headline, null);
  assert.equal(empty.about, null);
  assert.deepEqual(empty.location, { country: null, region: null, city: null, displayName: null });
  assert.deepEqual(empty.experience, []);
  assert.deepEqual(empty.education, []);
  assert.deepEqual(empty.skills, []);
  assert.deepEqual(empty.certifications, []);
  assert.deepEqual(empty.languages, []);
});

test('extractImageUrl correctly handles strings and LinkedIn VectorArtifacts', () => {
  const directUrl = 'https://media.licdn.com/dms/image/v2/test.jpg';
  assert.equal(extractImageUrl(directUrl), directUrl);

  const vectorArtifact = {
    vectorImage: {
      rootUrl: 'https://media.licdn.com/dms/image/v2/C4D03AQ/',
      artifacts: [
        { width: 100, height: 100, fileIdentifyingUrlPath: 'profile-100_100.jpg' },
        { width: 400, height: 400, fileIdentifyingUrlPath: 'profile-400_400.jpg' }
      ]
    }
  };
  assert.equal(extractImageUrl(vectorArtifact), 'https://media.licdn.com/dms/image/v2/C4D03AQ/profile-400_400.jpg');
});

test('parseLocation extracts city, region, and country', () => {
  assert.deepEqual(parseLocation('San Francisco, California, United States'), {
    city: 'San Francisco',
    region: 'California',
    country: 'United States',
    displayName: 'San Francisco, California, United States'
  });

  assert.deepEqual(parseLocation('London, United Kingdom'), {
    city: null,
    region: 'London',
    country: 'United Kingdom',
    displayName: 'London, United Kingdom'
  });

  assert.deepEqual(parseLocation('India'), {
    city: null,
    region: null,
    country: 'India',
    displayName: 'India'
  });
});

test('parseDateRange parses ranges and durations', () => {
  const result = parseDateRange('Jan 2021 - Present · 3 yrs 8 mos');
  assert.equal(result.startDate, 'Jan 2021');
  assert.equal(result.endDate, 'Present');
  assert.equal(result.dateRange, 'Jan 2021 - Present');
  assert.equal(result.duration, '3 yrs 8 mos');
});

test('extractPublicIdentifier parses slug from profile url', () => {
  assert.equal(extractPublicIdentifier('https://www.linkedin.com/in/satyanadella/'), 'satyanadella');
  assert.equal(extractPublicIdentifier('https://linkedin.com/in/john-doe-123'), 'john-doe-123');
});

test('extractIdentityAndAbout extracts identity from synthetic top card fixture', () => {
  const fixture = {
    componentKey: 'com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity',
    firstName: 'Ada',
    lastName: 'Lovelace',
    headline: 'Computing Pioneer & Mathematician',
    summary: 'Pioneer of computer algorithms and analytical engines.',
    locationName: 'London, England, United Kingdom',
    profilePicture: {
      rootUrl: 'https://media.licdn.com/dms/image/v2/ada/',
      artifacts: [{ width: 200, fileIdentifyingUrlPath: 'pic.jpg' }]
    }
  };

  const identity = extractIdentityAndAbout(fixture);
  assert.equal(identity.firstName, 'Ada');
  assert.equal(identity.lastName, 'Lovelace');
  assert.equal(identity.fullName, 'Ada Lovelace');
  assert.equal(identity.headline, 'Computing Pioneer & Mathematician');
  assert.equal(identity.about, 'Pioneer of computer algorithms and analytical engines.');
  assert.equal(identity.location.city, 'London');
  assert.equal(identity.profilePictureUrl, 'https://media.licdn.com/dms/image/v2/ada/pic.jpg');
});

test('extractExperience extracts experience entries from synthetic fixture', () => {
  const fixture = {
    componentKey: 'com.linkedin.sdui.generated.profile.dsl.impl.profileCardsExperienceOnly',
    elements: [
      {
        title: 'Lead Architect',
        companyName: 'Analytical Engine Corp',
        dateRange: 'Jan 1842 - Dec 1852 · 10 yrs',
        location: 'London, UK',
        description: 'Designed the first general-purpose computing machine algorithm.'
      }
    ]
  };

  const exp = extractExperience(fixture);
  assert.equal(exp.length, 1);
  assert.equal(exp[0].title, 'Lead Architect');
  assert.equal(exp[0].companyName, 'Analytical Engine Corp');
  assert.equal(exp[0].startDate, 'Jan 1842');
  assert.equal(exp[0].endDate, 'Dec 1852');
  assert.equal(exp[0].duration, '10 yrs');
});

test('extractEducation, extractCertifications, extractSkills, extractLanguages from below activity fixture', () => {
  const belowFixture = {
    education: {
      schoolName: 'University of London',
      degreeName: 'Master of Mathematics',
      fieldOfStudy: 'Mathematics',
      dateRange: '1830 - 1834'
    },
    certification: {
      name: 'Fellow of the Royal Society',
      authority: 'Royal Society',
      issueDate: '1840'
    },
    skills: [
      { skillName: 'Algorithm Design', endorsementCount: 99 },
      { skillName: 'Mathematical Modeling', endorsementCount: 42 }
    ],
    languages: [
      { languageName: 'English', proficiency: 'Native or bilingual proficiency' },
      { languageName: 'French', proficiency: 'Full professional proficiency' }
    ]
  };

  const edu = extractEducation(belowFixture);
  const cert = extractCertifications(belowFixture);
  const skills = extractSkills(belowFixture);
  const langs = extractLanguages(belowFixture);

  assert.equal(edu.length, 1);
  assert.equal(edu[0].schoolName, 'University of London');
  assert.equal(edu[0].degreeName, 'Master of Mathematics');

  assert.equal(cert.length, 1);
  assert.equal(cert[0].name, 'Fellow of the Royal Society');

  assert.equal(skills.length, 2);
  assert.equal(skills[0].name, 'Algorithm Design');
  assert.equal(skills[0].endorsementCount, 99);

  assert.equal(langs.length, 2);
  assert.equal(langs[0].name, 'English');
  assert.equal(langs[1].name, 'French');
});

test('mapLinkedInProfile merges all sections and produces a complete profile schema', () => {
  const topCard = {
    componentKey: 'profileCardsAboveActivity',
    fullName: 'Alan Turing',
    headline: 'Mathematician, Logician, Cryptanalyst',
    locationName: 'Wilmslow, Cheshire, United Kingdom',
    about: 'Father of theoretical computer science and artificial intelligence.'
  };

  const expCard = {
    componentKey: 'profileCardsExperienceOnly',
    elements: [
      {
        title: 'Cryptanalyst & Lead Researcher',
        companyName: 'Bletchley Park',
        dateRange: '1939 - 1945 · 6 yrs'
      }
    ]
  };

  const belowCard = {
    education: {
      schoolName: 'King\'s College, Cambridge',
      degreeName: 'PhD',
      fieldOfStudy: 'Mathematics and Logic',
      dateRange: '1931 - 1938'
    },
    skills: [{ skillName: 'Cryptanalysis', endorsementCount: 100 }],
    languages: [{ languageName: 'English', proficiency: 'Native' }]
  };

  const profile = mapLinkedInProfile({
    sourceUrl: 'https://www.linkedin.com/in/alan-turing',
    resolvedTrees: [topCard, expCard, belowCard]
  });

  assert.equal(profile.fullName, 'Alan Turing');
  assert.equal(profile.firstName, 'Alan');
  assert.equal(profile.lastName, 'Turing');
  assert.equal(profile.publicIdentifier, 'alan-turing');
  assert.equal(profile.headline, 'Mathematician, Logician, Cryptanalyst');
  assert.equal(profile.experience.length, 1);
  assert.equal(profile.experience[0].companyName, 'Bletchley Park');
  assert.equal(profile.education.length, 1);
  assert.equal(profile.education[0].schoolName, 'King\'s College, Cambridge');
  assert.equal(profile.skills.length, 1);
  assert.equal(profile.skills[0].name, 'Cryptanalysis');
  assert.equal(profile.languages.length, 1);
  assert.equal(profile.languages[0].name, 'English');
});
