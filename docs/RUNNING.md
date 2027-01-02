# Running it for real people

What to do once the server is online. Replace `YOUR-PROJECT-ID` everywhere.

## After every deploy

```
npm run smoke -- --project YOUR-PROJECT-ID
```

It looks at the website and server from the outside, like a stranger would. It changes nothing. Every line should say `ok`.

## Once: get told when something is wrong

In the [Google Cloud console](https://console.cloud.google.com), pick your project and open **Logging > Logs Explorer**. For each row, paste the search, press **Create alert**, and choose your email.

| Search for | Meaning |
|---|---|
| `"NEW REPORT"` | Someone reported a person. Look within a day. Apple expects it |
| `"APP PROBLEM"` | The app crashed on someone's phone. It has the version and where it happened, never who |
| `resource.type="cloud_run_revision" severity>=ERROR` | The server had a problem |

Set the shortest time between emails to an hour or more, so one bad day isn't a hundred emails.

## Once: turn on backups

```
gcloud firestore backups schedules create --project YOUR-PROJECT-ID --database='(default)' --recurrence=daily --retention=7d
```

Backups cost a little for storage. Deleted accounts stay in a backup until it runs out, so keep the time short and mention it in your privacy policy.

## Looking after people

First sign in with Google's tool: `gcloud auth application-default login`. Then:

| You want to | Run |
|---|---|
| See if all is well: the regular jobs, and waiting reports | `npm run admin -- --project YOUR-PROJECT-ID status` |
| Read open reports | `... reports` |
| See one report, with the name and picture as they were then | `... report REPORT-ID` |
| Take down a picture or a name | `... take-down photo USER-ID` or `... take-down name USER-ID` |
| Close an account now | `... suspend USER-ID "harassment"` |
| Open it again | `... restore USER-ID` |
| Mark a report as dealt with | `... handled REPORT-ID "account closed"` |
| Delete an account when someone asks by email | `... find EMAIL` or `... find @USERNAME`, then `... delete USER-ID` |
| Ask people with an old version to update | `... min-version ios 1.2.0` |

Never change the `PHONE_KEY` secret. Every phone number would have to be added again.

Before deleting by email, make sure the request comes from the address on the account.

Someone who was suspended could sign up again with a different Apple or Google account. They would still need a friend's invite, so they can't reach anyone who doesn't want them.

**For each report:** read it, look at how many there are about the same person, take down a bad picture or name, and close the account if someone was harassed or threatened. Then mark it as handled and write what you did. A report with a child in danger or a real threat goes to the police too. Only people who can sign in to your Google project can see reports. Don't paste them into chats or GitHub.

**For Apple's reviewers:** `... review-open 30 YOUR-DOMAIN` makes their sign-ins, and `... review-close` deletes them. [REVIEW_NOTES](app-store/REVIEW_NOTES.md) has the rest.

## Once: notice when it stops

The alerts above only fire when something goes wrong loudly. If Google stops running the timers, nobody's phone rings and there is no error. Once a minute the server notes that it's alive in `ops/heartbeat`. Run `status` now and then. For an email, go to **Cloud Scheduler** in the Google Cloud console and create an alert on failed jobs for `minuteJob`.

## If data is lost

1. List the backups: `gcloud firestore backups list --project YOUR-PROJECT-ID`
2. Put one into a **new** database next to the old one: `gcloud firestore databases restore --project YOUR-PROJECT-ID --source-backup=BACKUP-NAME --destination-database=restored`
3. Look at it before you change anything. Then either copy back what was lost, or ask Claude Code to switch the server to the restored one.
4. People who deleted their account after the backup was made come back in it. Delete them again before anyone uses it.

Try this once before you have real users. It has never been tried here.

## If a new version is bad

- **Server:** `git checkout` the last good commit, then `npm run deploy -- --project YOUR-PROJECT-ID`.
- **App:** it can't be pulled back from phones. Fix it, upload a new build, and use `min-version` if the old one must not be used any more.

## What cleans itself up

Every hour the server deletes used-up invites, planning data older than two weeks and old usage counts, and usernames that were given up a month ago. Calls that lost their timer are ended every minute.
