import React from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import './PolicyPage.css';

const LAST_UPDATED = 'April 27, 2026';

const POLICY_MAP = {
  privacy: {
    title: 'Privacy Policy',
    summary: 'How DragonBug LLC collects, uses, and protects personal information.',
    sections: [
      {
        heading: 'Information We Collect',
        paragraphs: [
          'We collect account details, transaction records, operational logs, and support communications required to provide and improve our services.',
          'We only process personal data that is relevant for order operations, account security, compliance, and customer support.'
        ]
      },
      {
        heading: 'How We Use Information',
        paragraphs: [
          'Data is used for account management, payment and order processing, fraud prevention, legal compliance, and service quality improvement.',
          'DragonBug LLC does not sell personal data to third parties.'
        ]
      },
      {
        heading: 'Data Rights',
        paragraphs: [
          'You may request access, correction, or deletion of personal data where applicable by law.',
          'For privacy requests, contact contact@dragonbugllc.com and include enough information to verify account ownership.'
        ]
      }
    ]
  },
  terms: {
    title: 'Terms of Service',
    summary: 'Rules and conditions for using DragonBug LLC services.',
    sections: [
      {
        heading: 'Use of Services',
        paragraphs: [
          'By using this platform, you agree to provide accurate information and comply with applicable laws and regulations.',
          'Unauthorized access attempts, abuse, or illegal use may result in restriction or termination of access.'
        ]
      },
      {
        heading: 'Service Availability',
        paragraphs: [
          'Services are provided on an as-available basis and may be updated, modified, or temporarily interrupted for maintenance and operational reasons.',
          'We may apply security controls to protect users, systems, and business operations.'
        ]
      },
      {
        heading: 'Limitation of Liability',
        paragraphs: [
          'To the extent permitted by law, DragonBug LLC is not liable for indirect or consequential damages arising from service use.',
          'Users are responsible for ensuring the lawful and accurate use of the platform in their own operations.'
        ]
      }
    ]
  },
  refund: {
    title: 'Refund Policy',
    summary: 'Conditions and process for refund requests.',
    sections: [
      {
        heading: 'Eligibility',
        paragraphs: [
          'Refund requests are reviewed case-by-case based on service type, fulfillment status, and applicable transaction terms.',
          'Requests should be submitted within 7 calendar days from the transaction date unless a different contract term applies.'
        ]
      },
      {
        heading: 'How to Request',
        paragraphs: [
          'Send a request to contact@dragonbugllc.com with order ID, transaction details, and reason for refund.',
          'Additional verification may be required before approval.'
        ]
      },
      {
        heading: 'Processing',
        paragraphs: [
          'Approved refunds are returned through the original payment channel when possible.',
          'Actual settlement timing depends on payment providers and banking systems.'
        ]
      }
    ]
  },
  shipping: {
    title: 'Shipping Policy',
    summary: 'Shipping service terms, timelines, and delivery notes.',
    sections: [
      {
        heading: 'Shipping Scope',
        paragraphs: [
          'Shipping methods and carriers vary by destination, package type, and selected service level.',
          'Estimated timelines are not guaranteed and may be impacted by carrier operations or external factors.'
        ]
      },
      {
        heading: 'Tracking and Delivery',
        paragraphs: [
          'Tracking details are provided when available by the assigned carrier.',
          'Delays related to customs, weather, peak seasons, or third-party logistics are outside DragonBug LLC direct control.'
        ]
      },
      {
        heading: 'Shipping Support',
        paragraphs: [
          'For shipping support, contact contact@dragonbugllc.com with order ID and tracking reference.',
          'Our team will assist based on available carrier information and shipment records.'
        ]
      }
    ]
  },
  contact: {
    title: 'Contact & Support',
    summary: 'Official business and support contact details.',
    sections: [
      {
        heading: 'Business Information',
        paragraphs: [
          'Legal Entity: DragonBug LLC',
          'Registered Address: 30 N Gould St Ste N Sheridan, WY 82801, Wyoming, United States.',
          'Registered Agent: Nguyen Dang Ngoc Thanh (Thanh Dang Ngoc Nguyen)',
          'EIN: 98-1932106'
        ]
      },
      {
        heading: 'Support Channels',
        paragraphs: [
          'Email: contact@dragonbugllc.com',
          'Phone: +1 (307) 248-5984',
          'Please include account or order details for faster support handling.'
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

const PolicyPage = () => {
  const { policyType } = useParams();
  const policy = POLICY_MAP[policyType];

  if (!policy) {
    return <Navigate to="/policies/privacy" replace />;
  }

  return (
    <div className="policy-page">
      <div className="policy-shell">
        <header className="policy-header">
          <Link to="/introduce" className="policy-back-link">Back to Introduce</Link>
          <div className="policy-chip">Last updated: {LAST_UPDATED}</div>
          <h1>{policy.title}</h1>
          <p>{policy.summary}</p>
        </header>

        <nav className="policy-nav" aria-label="Policy navigation">
          {POLICY_NAV.map((item) => (
            <Link
              key={item.key}
              to={`/policies/${item.key}`}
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
          <p>DragonBug LLC | contact@dragonbugllc.com | +1 (307) 248-5984</p>
          <p>30 N Gould St Ste N Sheridan, WY 82801, Wyoming, United States</p>
        </footer>
      </div>
    </div>
  );
};

export default PolicyPage;
