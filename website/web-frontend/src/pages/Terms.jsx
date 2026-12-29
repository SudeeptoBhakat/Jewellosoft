import InfoPage from '../components/InfoPage';

export default function Terms() {
  return (
    <InfoPage
      eyebrow="Legal"
      title="Terms & Conditions"
      heading="Terms & Conditions"
      description="Terms and Conditions for JewelloSoft Community Edition, distributed under the JewelloSoft Community License v1.0."
      intro="These terms govern the use of JewelloSoft Community Edition. The software is distributed under the JewelloSoft Community License v1.0, reproduced below. By downloading, installing, or using the software, you agree to these terms."
    >
      <div className="info-card terms-summary">
        <h2>At a glance</h2>
        <ul>
          <li>Free to use for personal, educational, research, evaluation, and internal non-commercial work.</li>
          <li>Commercial use, resale, paid hosting, and paid support are reserved by the copyright holder.</li>
          <li>Modified versions must be clearly marked and must not imply endorsement.</li>
          <li>The software is provided as-is, without warranty.</li>
        </ul>
        <p>
          This summary is for convenience only. The full license text below controls.
        </p>
      </div>

      <section>
        <p className="terms-meta">
          <strong>JewelloSoft Community License v1.0</strong><br />
          Copyright © 2026 Sudeepta Bhakat<br />
          Last updated: December 14, 2026
        </p>

        <p>
          Permission is hereby granted to any person obtaining a copy of this software and
          associated documentation files to use, study, modify, and distribute the software for
          non-commercial purposes only, subject to the following terms.
        </p>
      </section>

      <section>
        <h2>1. Copyright Notice</h2>
        <p>
          The above copyright notice and this license shall be included in all copies or
          substantial portions of the software.
        </p>
      </section>

      <section>
        <h2>2. Non-Commercial Use</h2>
        <p>
          The software may be used, modified, and distributed solely for personal, educational,
          research, evaluation, or internal non-commercial purposes.
        </p>
      </section>

      <section>
        <h2>3. Commercial Rights Reserved</h2>
        <p>
          All commercial rights are exclusively reserved by the copyright holder, Sudeepta
          Bhakat.
        </p>
        <p>Without prior written permission from the copyright holder, you may not:</p>
        <ul>
          <li>Sell this software</li>
          <li>Sell copies of modified versions</li>
          <li>Offer subscriptions based on this software</li>
          <li>Provide Software-as-a-Service (SaaS)</li>
          <li>Provide paid hosting services</li>
          <li>Provide paid installation or deployment services</li>
          <li>Provide paid maintenance or support services</li>
          <li>Rebrand and resell the software</li>
          <li>Remove or alter copyright notices</li>
          <li>Use the software as part of a commercial product or service</li>
          <li>Redistribute the software for commercial gain</li>
        </ul>
      </section>

      <section>
        <h2>4. Modifications</h2>
        <p>
          Modified versions must clearly state that they are modified versions and must not
          imply endorsement by the original author.
        </p>
      </section>

      <section>
        <h2>5. Trademark</h2>
        <p>
          "JewelloSoft" and associated logos, branding, and artwork remain the exclusive property
          of the copyright holder and may not be used to market, promote, or distribute
          derivative works without permission.
        </p>
      </section>

      <section>
        <h2>6. Termination</h2>
        <p>
          Any violation of this license automatically terminates the rights granted under this
          license.
        </p>
      </section>

      <section>
        <h2>7. Disclaimer</h2>
        <p>
          THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
          INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
          PARTICULAR PURPOSE, AND NONINFRINGEMENT.
        </p>
        <p>
          IN NO EVENT SHALL THE COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES, OR OTHER
          LIABILITY ARISING FROM THE USE OF THE SOFTWARE.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          For commercial licensing or permission requests, contact{' '}
          <a href="mailto:sudeeptabhakat03@gmail.com">sudeeptabhakat03@gmail.com</a>.
        </p>
        <p>
          <a
            href="https://github.com/SudeeptoBhakat/Jewellosoft/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
          >
            View the canonical license on GitHub <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
          </a>
        </p>
      </section>
    </InfoPage>
  );
}
