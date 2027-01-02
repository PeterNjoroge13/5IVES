# Encryption, countries and other legal questions

Claude Code isn't a lawyer. These are the questions you will be asked, with what the app does. Rules were read on 2027-01-01.

## Encryption

Apple asks at every upload, unless the app answers in advance. The app doesn't answer in advance, because the answer is a legal statement that only you can make.

What is true about the app: it uses standard encryption only. Web requests use the iPhone's own. Call sound is encrypted by WebRTC, which brings its own copy of standard methods (DTLS and SRTP). It invents none.

What that usually means: choose **"Standard encryption algorithms instead of, or in addition to, using or accessing the encryption within Apple's operating system"**. Then Apple asks if the app will be available in France, and wants a French declaration if it is. The simplest start is to leave France out until you have that. US rules may also want a yearly self-classification report. [Apple's page](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption) explains each answer.

Once you're sure of the answer, `ITSAppUsesNonExemptEncryption` in `app.config.ts` under `ios.infoPlist` saves you the question each time.

## Countries

| Where | What to know |
|---|---|
| China mainland | Leave it out. Apple removes apps with CallKit there |
| France | Needs the encryption declaration above |
| European Union | You have to say if you are a "trader" under the Digital Services Act. Traders' addresses and phone numbers are shown on the listing |
| Texas, Utah, Louisiana, California, Brazil and others | New laws about checking people's age in app stores, with different dates. Apple offers the Declared Age Range API for them. The app doesn't use it: it asks people to confirm that they are 18. **Ask a lawyer whether that is enough** |

A small start in one country, such as the US without special-rule states or Canada, is a fair way to lower the number of questions. That's your choice.

## For someone qualified to read

- [ ] Privacy policy and terms (`packages/shared/src/legal.ts`). Then set `legalIsDraft` to `false`
- [ ] Backups: deleted accounts stay in them for up to seven days. The policy doesn't say so yet, because backups aren't on
- [ ] GDPR and UK GDPR, if you open there: legal basis, a contact in the EU, agreements with Firebase, LiveKit and Twilio
- [ ] Age laws, above
- [ ] Recording laws don't apply to the app itself, because it doesn't record. The terms ask people not to either
- [ ] The name: "FIVES" is a registered US trademark for a sports app (reg. no. 8363173). You accepted that risk for a small launch. The name lives in one file, so it's quick to change
