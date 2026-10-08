import React from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import './PolicyPage.css';

const LAST_UPDATED = 'April 27, 2026';

const POLICY_MAP = {
  privacy: {
    title: 'Privacy Policy',
    summary: 'How TinyCricket Bug LLC collects, uses, and protects personal information.',
    sections: [
      {
        heading: 'Information We Collect',
        paragraphs: [
          'We collect account details, transaction records, operational logs, and support communications required to provide and improve our services.',
          'We process only data necessary for order operations, security, compliance, and customer support.'
        ]
      },
      {
        heading: 'How We Use Information',
        paragraphs: [
          'Data is used for account administration, order processing, fraud prevention, legal compliance, and service performance monitoring.',
          'TinyCricket Bug LLC does not sell personal data to third parties.'
        ]
      },
      {
        heading: 'Data Rights',
        paragraphs: [
          'You may request access, correction, or deletion of personal data where applicable by law.',
          'For privacy requests, contact Contact@TINYCRICKETBUG.COM and include account verification details.'
        ]
      }
    ]
  },
  terms: {
    title: 'Terms of Service',
    summary: 'Terms and conditions for using Theuniff Tinycricket services.',
    sections: [
      {
        heading: 'Service Usage',
        paragraphs: [
          'By using this platform, you agree to provide accurate information and comply with applicable laws and marketplace requirements.',
          'Unauthorized access attempts, abuse, or unlawful activity may result in account suspension or termination.'
        ]
      },
      {
        heading: 'Availability and Changes',
        paragraphs: [
          'Services are provided on an as-available basis and may change due to maintenance, security updates, or operational improvements.',
          'We may apply safeguards to maintain platform integrity and account safety.'
        ]
      },
      {
        heading: 'Liability',
        paragraphs: [
          'To the extent permitted by law, TinyCricket Bug LLC is not liable for indirect or consequential damages from service use.',
          'Users remain responsible for lawful usage and accurate operational data.'
        ]
      }
    ]
  },
  refund: {
    title: 'Refund Policy',
    summary: 'Eligibility and process for refund requests.',
    sections: [
      {
        heading: 'Eligibility',
        paragraphs: [
          'Refund requests are reviewed case-by-case based on service type, usage status, and applicable billing terms.',
          'Requests should be submitted within 7 calendar days from the charge date unless specified otherwise in contract terms.'
        ]
      },
      {
        heading: 'Request Process',
        paragraphs: [
          'Send refund requests to Contact@TINYCRICKETBUG.COM with transaction details and reason for request.',
          'Additional validation may be required before approval.'
        ]
      },
      {
        heading: 'Processing Timeline',
        paragraphs: [
          'Approved refunds are issued through the original payment method where available.',
          'Processing times may vary by payment provider and banking systems.'
        ]
      }
    ]
  },
  shipping: {
    title: 'Shipping Policy',
    summary: 'Shipping operations and delivery support policy.',
    sections: [
      {
        heading: 'Shipping Scope',
        paragraphs: [
          'Shipping methods and carrier options vary by destination, package type, and selected service level.',
          'Estimated timelines are not guaranteed and may be affected by external logistics factors.'
        ]
      },
      {
        heading: 'Tracking and Delays',
        paragraphs: [
          'Tracking details are provided when available by carrier services.',
          'Carrier, customs, weather, and peak-season delays are outside TinyCricket Bug LLC direct operational control.'
        ]
      },
      {
        heading: 'Shipping Support',
        paragraphs: [
          'For shipping assistance, contact Contact@TINYCRICKETBUG.COM with order ID and tracking information.',
          'Support responses are based on available carrier and operational records.'
        ]
      }
    ]
  },
  contact: {
    title: 'Contact & Support',
    summary: 'Official company and support information.',
    sections: [
      {
        heading: 'Business Information',
        paragraphs: [
          'Legal Entity: TinyCricket Bug LLC',
          'State of Formation: Montana',
          'Registered Address: 1001 S. Main St. STE 600, Kalispell, FLATHEAD COUNTY, MT 59901 USA.',
          'Authorized Contact: Pham Ha Lam (Lam Ha Pham)'
        ]
      },
      {
        heading: 'Support Channels',
        paragraphs: [
          'Email: Contact@TINYCRICKETBUG.COM',
          'Phone: +1 (406) 341-8233',
          'Please include order/account details to help us respond faster.'
        ]
      }
    ]
  }
};

const POLICY_NAV = [
  { key: 'privacy', label: 'Privacy Policy' },
  { key: 'terms', label: 'Terms of Service' },
  { key: 'refund', label: 'Refund Policy' },
  { key: 'shipping', label: 'Shipping Policy' },
  { key: 'contact', label: 'Contact & Support' }
];

const TinyPolicyPage = () => {
  const { policyType } = useParams();
  const policy = POLICY_MAP[policyType];

  if (!policy) {
    return <Navigate to="/tiny-policies/privacy" replace />;
  }

  return (
    <div className="policy-page">
      <div className="policy-shell">
        <header className="policy-header">
          <Link to="/introduce-tinycricket" className="policy-back-link">Back to Introduce</Link>
          <div className="policy-chip">Last updated: {LAST_UPDATED}</div>
          <h1>{policy.title}</h1>
          <p>{policy.summary}</p>
        </header>

        <nav className="policy-nav" aria-label="Policy navigation">
          {POLICY_NAV.map((item) => (
            <Link
              key={item.key}
              to={`/tiny-policies/${item.key}`}
              className={item.key === policyType ? 'active' : ''}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <main className="policy-content">
          {policy.sections.map((section) => (
            <section key={section.heading} className="policy-section">
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
        </main>

        <footer className="policy-footer">
          <p>TinyCricket Bug LLC | Contact@TINYCRICKETBUG.COM | +1 (406) 341-8233</p>
          <p>1001 S. Main St. STE 600, Kalispell, FLATHEAD COUNTY, MT 59901 USA</p>
        </footer>
      </div>
    </div>
  );
};

export default TinyPolicyPage;
