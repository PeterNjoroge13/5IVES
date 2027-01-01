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
| Read open reports | `npm run admin -- --project YOUR-PROJECT-ID reports` |
| Close an account now | `... suspend USER-ID "harassment"` |
| Open it again | `... restore USER-ID` |
| Mark a report as dealt with | `... handled REPORT-ID "account closed"` |
| Delete an account when someone asks by email | `... find EMAIL` or `... find @USERNAME`, then `... delete USER-ID` |
| Ask people with an old version to update | `... min-version ios 1.2.0` |

Never change the `PHONE_KEY` secret. Every phone number would have to be added again.

Before deleting by email, make sure the request comes from the address on the account.

Someone who was suspended could sign up again with a different Apple or Google account. They would still need a friend's invite, so they can't reach anyone who doesn't want them.

## What cleans itself up

Every hour the server deletes used-up invites, planning data older than two weeks and old usage counts, and usernames that were given up a month ago. Calls that lost their timer are ended every minute.
