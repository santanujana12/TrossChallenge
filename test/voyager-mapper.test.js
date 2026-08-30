import assert from 'node:assert/strict';
import test from 'node:test';
import { mapVoyagerProfile } from '../src/linkedin/voyager-mapper.js';

test('voyager-mapper correctly normalizes Dash format entities', () => {
  const sampleVoyagerData = {
    included: [
      {
        $type: 'com.linkedin.voyager.dash.identity.profile.Profile',
        firstName: 'Satya',
        lastName: 'Nadella',
        headline: 'Chairman and CEO at Microsoft',
        summary: 'Passionate about empowering every person on the planet to achieve more.',
        locationName: 'Redmond, Washington, United States',
        profilePicture: {
          displayImageReference: {
            vectorImage: {
              rootUrl: 'https://media.licdn.com/dms/image/v2/',
              artifacts: [{ fileIdentifyingUrlPathSegment: 'profile.jpg' }]
            }
          }
        }
      },
      {
        $type: 'com.linkedin.voyager.dash.identity.profile.Position',
        title: 'Chief Executive Officer',
        companyName: 'Microsoft',
        locationName: 'Redmond, WA',
        timePeriod: {
          startDate: { year: 2014, month: 2 }
        },
        description: 'Leading global cloud and computing transformation.'
      },
      {
        $type: 'com.linkedin.voyager.dash.identity.profile.Education',
        schoolName: 'University of Chicago Booth School of Business',
        degreeName: 'Master of Business Administration',
        fieldOfStudy: 'Business',
        timePeriod: {
          startDate: { year: 1995 },
          endDate: { year: 1997 }
        }
      },
      {
        $type: 'com.linkedin.voyager.dash.identity.profile.Skill',
        name: 'Cloud Computing',
        endorsementCount: 99
      },
      {
        $type: 'com.linkedin.voyager.dash.identity.profile.Language',
        name: 'English',
        proficiency: 'Native'
      }
    ]
  };

  const profile = mapVoyagerProfile({
    sourceUrl: 'https://www.linkedin.com/in/satyanadella/',
    voyagerData: sampleVoyagerData
  });

  assert.equal(profile.firstName, 'Satya');
  assert.equal(profile.lastName, 'Nadella');
  assert.equal(profile.fullName, 'Satya Nadella');
  assert.equal(profile.headline, 'Chairman and CEO at Microsoft');
  assert.equal(profile.publicIdentifier, 'satyanadella');
  assert.equal(profile.location.city, 'Redmond');
  assert.equal(profile.location.region, 'Washington');
  assert.equal(profile.location.country, 'United States');
  assert.equal(profile.profilePictureUrl, 'https://media.licdn.com/dms/image/v2/profile.jpg');

  assert.equal(profile.experience.length, 1);
  assert.equal(profile.experience[0].title, 'Chief Executive Officer');
  assert.equal(profile.experience[0].companyName, 'Microsoft');
  assert.equal(profile.experience[0].startDate, '2014-02');
  assert.equal(profile.experience[0].endDate, 'Present');

  assert.equal(profile.education.length, 1);
  assert.equal(profile.education[0].schoolName, 'University of Chicago Booth School of Business');
  assert.equal(profile.education[0].degreeName, 'Master of Business Administration');

  assert.equal(profile.skills.length, 1);
  assert.equal(profile.skills[0].name, 'Cloud Computing');
  assert.equal(profile.skills[0].endorsementCount, 99);

  assert.equal(profile.languages.length, 1);
  assert.equal(profile.languages[0].name, 'English');
});
