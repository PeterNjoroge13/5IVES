# App Store pictures

The pictures aren't in this folder yet. GitHub made them on 2027-01-02, and they are at the bottom of [this run](https://github.com/PeterNjoroge13/5IVES/actions/runs/53242646455), under "app-store-pictures". GitHub deletes them after 30 days.

**What they are:** seven screens each on a simulated iPhone 18 Pro Max and iPhone 18 Pro. It is the real iPhone app with made-up people, in Apple's simulator. They are not from a physical phone, and they are not browser pictures.

**Not checked yet:** nobody has looked at them. Before using them, see that:

- each one shows the right screen, with nothing cut off or still loading
- the large ones are a size App Store Connect takes for the largest iPhone, and the others for the medium one. It says so right away when you drop them in
- they have no see-through parts

**To make new ones:** GitHub > Actions > Phone builds > Run workflow, choose the branch, and tick "Only take the App Store pictures". It takes about 40 minutes. The list of screens is at the top of `scripts/take-shots.mjs`.

The ringing screen belongs to iOS, so it isn't among them. A picture of that needs a real phone.
