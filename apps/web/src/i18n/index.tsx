import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Minimal typed i18n. English is the default. Japanese is supported throughout. Rules (see CLAUDE.md, invariant 8):
 *
 *   - No hardcoded user-facing strings in components — everything through t().
 *   - Every key exists in BOTH dictionaries; `satisfies` makes a missing
 *     Japanese key a compile error, not a runtime fallback.
 *   - The copy below is taken from the blessed Claude Design prototype
 *     (design_handoff_katarou) wherever a surface exists there; keep the
 *     TODO(native-review) marker until a native speaker approves it.
 *
 * Interpolation: t(key, { name: value }) replaces `{name}` tokens. That is the
 * ceiling of cleverness here — if plural rules or ICU formatting are ever
 * needed, switch to react-i18next instead.
 */

const en = {
  "ex.propose": "Propose an exchange",
  "ex.paid": " · 1 credit",
  "ex.with": "Exchange with {name}",
  "ex.session": "Suggest a time",
  "ex.later": "Arrange in chat",
  "ex.plain": "Send a contact request and work out the details together after they accept.",
  "ex.once": "Just once",
  "ex.languages": "Languages",
  "ex.yourTime": "First session · {zone}",
  "ex.shared": "Shared start times",
  "ex.custom": "Choose a different time",
  "ex.date": "Date",
  "ex.choose": "Choose a time",
  "ex.otherDay": "Choose another date",
  "ex.privacy": "Both of you can see the proposal. The service stores the details with your request. Only chat messages are end-to-end encrypted.",
  "ex.send": "Send proposal",
  "ex.review": "Review proposal",
  "ex.suggest": "Suggest another time",
  "ex.sendTime": "Send new time",
  "ex.accept": "Accept exchange",
  "ex.free": "Time changes are free. Declining closes the exchange for both of you.",
  "ex.closed": "Exchange closed",
  "ex.awaiting": "Waiting for a reply",
  "ex.withdraw": "Withdraw request",
  "ex.newTime": "New time suggested",
  "ex.agreed": "Agreed exchange",
  "ex.invalid": "Check the languages and choose a future start time.",
  "ex.stale": "This proposal changed or is no longer available. Reload to see the latest requests.",
  "ex.past": "This time has passed. Suggest another time to continue.",
  "ex.failed": "Couldn’t update requests. Check your connection and try again.",

  "match.more": "More filters",
  "match.less": "Fewer filters",
  "practice.title": "Finding partners",
  "practice.looking": "Looking for partners",
  "practice.pauseHint": "Turn this off to leave the directory and pause new requests. Your conversations stay open.",
  "practice.mail": "Email me about new and accepted requests",
  "practice.mailHint": "At most once an hour. You can turn this off here anytime.",
  "practice.weeklyHours": "Usual practice times and preferences",
  "practice.private": "Optional. Signed-in members can see these details when you’re listed, even on a public profile. Add times in your time zone.",
  "practice.needZone": "Choose a time zone above to share your hours.",
  "practice.invalid": "Check your practice times and preferences.",
  "practice.loadError": "Couldn’t load your profile settings. Reload to try again.",
  "practice.day": "Day of week",
  "practice.from": "Start time",
  "practice.until": "End time",
  "practice.remove": "Remove time",
  "practice.add": "+ Add weekly time",
  "practice.voice": "Voice",
  "practice.video": "Video",
  "practice.text": "Text",
  "practice.inPerson": "In person",
  "practice.frequency": "Frequency",
  "practice.duration": "Session length",
  "practice.any": "Flexible",
  "practice.occasional": "Occasionally",
  "practice.weekly": "Weekly",
  "practice.twice": "Twice a week",
  "practice.often": "3+ times a week",
  "practice.minutes": "{n} min",
  "match.activity": "Last active",
  "match.day": "Active in the last day",
  "match.week": "Active in the last week",
  "match.fortnight": "Active in the last 2 weeks",
  "match.month": "Active in the last 30 days",
  "match.showWeek": "Last 7 days",
  "match.showFortnight": "Last 14 days",
  "match.showMonth": "Last 30 days",
  "match.format": "Format",
  "match.overlap": "Shared times only",
  "match.noOverlap": "No shared session time in the next 7 days",
  "match.shared": "Shared times · {zone}",
  "match.paused": "You’re currently out of the directory.",
  "match.manage": "Edit preferences",
  "match.cost": "Request · 1 credit",
  "match.again": "Reload requests",
  "match.loadError": "Couldn’t check your requests or balance.",
  "match.changed": "The request price changed. Review it before sending again.",
  "match.unavailable": "This introduction is no longer available. Nothing was spent.",
  "match.closed": "Already requested",
  "match.expiry": "Pending requests expire 7 days after the original request, even if the proposed time changes.",

  "nav.directory": "Directory",
  "nav.messages": "Messages",
  "nav.profile": "Your profile",
  "nav.signout": "Sign out",
  "nav.signin": "Sign in",

  // Directory
  "dir.guestBanner":
    "You're browsing as a guest. Sign in to see full handles and bios, and to request contact.",
  "dir.seeFull": "Sign in for the full bio",
  "dir.offlineBanner":
    "Offline — showing the list fetched {min} min ago. Search still runs on your device.",
  "dir.createProfile.pre": "",
  "dir.createProfile.link": "Create your profile",
  "dir.createProfile.post": " to get reciprocal-match ranking and appear in the directory.",
  "dir.filterSpeak": "They speak",
  "dir.filterLearn": "They're learning",
  "dir.filterLevel": "Min level",
  "dir.filterSearch": "Search bios",
  "dir.searchPlaceholder": "e.g. film, engineer, Osaka…",
  "dir.filterAny": "Any",
  "dir.mutualOnly": "Mutual matches only",
  "dir.requestContact": "Request contact",
  "dir.mutual": "Mutual match",
  "dir.metaProfiles": "{count} profiles",
  "dir.metaMutual": "Showing {count} mutual matches",
  "dir.metaUpdatedNow": "Updated just now",
  "dir.metaUpdated": "Updated {min} min ago",
  "dir.metaUpdatedOffline": "Updated {min} min ago (offline)",
  "dir.metaDevice": "Search runs on your device",
  "dir.emptyTitle": "No members match",
  "dir.emptyBody": "Try removing the minimum level, or changing your search terms.",
  "dir.clearFilters": "Clear filters",
  "dir.loadError": "Couldn't load the directory: {error}",

  "card.message": "Message",
  "card.requested": "Requested",
  "card.acceptRequest": "Accept request",
  "card.speaks": "Speaks {lang}",
  "card.learning": "Learning {lang}",

  // Sign-in
  "si.title": "Sign in",
  "si.blurb":
    "No password. We'll email you a one-time sign-in link. The link is valid for 15 minutes.",
  "si.email": "Email address",
  "si.send": "Send sign-in link",
  "si.sending": "Sending…",
  "si.retry": "Send again",
  "si.newAcct": "If you don't have an account yet, one is created for this address.",
  "si.sentTitle": "Link sent",
  "si.sentBody": "Open the email we sent to {email} and tap the link. It's valid for 15 minutes.",
  "si.notArrived": "Didn't arrive?",
  "si.resend": "Resend",
  "si.useAnother": "Use another address",
  "si.errBanner": "Couldn't send. Check your connection and try again.",
  "si.refused": "We can't create an account with this email address. Please use a different one.",
  "si.captchaFailed": "We couldn't confirm this browser. Reload the page and try again.",

  // Profile
  "pr.signInPrompt": "Sign in to edit your profile.",
  "pr.loading": "Loading your profile…",
  "pr.title": "Profile",
  "pr.saved": "Saved",
  "pr.errCount": "{n} fields need attention",
  "pr.handle": "Handle",
  "pr.handleHint": "Letters, numbers and _ only · you can change it later",
  "pr.handleTaken": "That handle is already taken.",
  "da.title": "Delete account",
  "da.blurb": "Removes your profile and messaging keys from Katarou. This can't be undone.",
  "da.open": "Delete account…",
  "da.dialogTitle": "Delete your account?",
  "da.removedLabel": "This removes:",
  "da.removed1":
    "your profile, which leaves the directory at its next update (within about an hour), with your note to moderators and the results of its automatic checks",
  "da.removed2": "your encryption keys on the server and your pending contact requests",
  "da.removed3": "messages to or from you that are still on the server, waiting to be delivered",
  "da.removed4": "your message history and keys in this browser",
  "da.removedCredits": "your unused contact request credits ({n}), which aren't refunded",
  "da.unknownCredits": "any unused contact request credits, which won't be refunded",
  "da.removedPurchases": "the record of your credit purchases (Stripe keeps its own record of each payment)",
  "da.keptLabel": "This does not remove:",
  "da.kept1": "messages already delivered, which stay on the other person's device",
  "da.kept2": "reports and moderation records about this account",
  "da.keptPayment": "a one-way code for each delivered pack to prevent processing it twice, with no link to your account",
  "da.handleHeld": "Nobody else can take your handle for 6 months.",
  "da.final": "You can't undo this. To use Katarou again, you'd sign up as a new member.",
  "da.cancel": "Cancel",
  "da.confirm": "Delete my account",
  "da.deleting": "Deleting…",
  "da.failed": "Couldn't delete your account. Check your connection and try again.",
  "dir.accountDeleted": "Your account was deleted.",
  "dir.cleanupPending": "Your account was deleted. Some data may remain in this browser. Close all Katarou tabs and clear this site's data in your browser settings.",
  "pr.name": "Display name",
  "pr.nameHint": "Doesn't have to be your real name",
  "pr.bio": "Bio",
  "pr.bioErr": "Please keep it under {max} characters.",
  "pr.bioHint":
    "In up to {max} characters: what you're studying and why, topics you'd like to talk about, and how often you'd like to talk.",
  "pr.bioPlaceholder":
    "Learning Spanish for travel, around A2. I like cooking, football and podcasts. Happy to talk for 30 minutes once or twice a week, in my evenings.",
  "pr.noPhotos":
    "There are no profile photos. This is a place to practise languages, not to date, and we don't store pictures of anyone's face. Your bio does the introducing.",
  "pr.country": "Country",
  "pr.countryNone": "—",
  "pr.tz": "Time zone",
  "pr.tzNone": "—",
  "pr.natives": "Native languages (choose any)",
  "pr.learn": "Learning — language & level",
  "pr.addLang": "Add a language",
  "pr.vis": "Visibility",
  "pr.visPublic": "Public",
  "pr.visPublicDesc": "Shown to everyone, including signed-out visitors.",
  "pr.visMembers": "Members only",
  "pr.visMembersDesc": "Shown only to signed-in members.",
  "pr.visHidden": "Hidden",
  "pr.visHiddenDesc": "Not listed in the directory. Ongoing conversations continue.",
  "pr.save": "Save",
  "pr.savedJustNow": "Last saved just now",
  "pr.fixErrors": "Fix the errors to save",
  "pr.intake": "A few words for our moderators",
  "pr.intakeOptional": "(optional)",
  "pr.intakeHint":
    "2–3 sentences, in any language: which languages you want to practise, and how. Only moderators see this; it isn't on your profile.",
  "pr.intakeErr": "Write a short note (up to {max} characters) so your profile can be checked.",
  "pr.screenNotice":
    "Before your profile appears in the directory, its text and your note to moderators are checked automatically for spam and scams. Your messages are end-to-end encrypted and are never part of this check.",
  "rv.checking": "Checking your profile…",
  "rv.approved":
    "Your profile passed the check. Unless it's hidden, it appears in the directory at its next update, within about an hour.",
  "rv.pending":
    "Your profile is waiting to be checked, so it isn't in the directory yet. This usually takes a few minutes.",
  "rv.dailyLimit":
    "You've changed your profile several times today, so its next check runs within a day. Until then, it isn't in the directory.",
  "rv.intakeMissing": "Add a few words for our moderators and save, so your profile can be checked.",
  "rv.flagged":
    "A moderator will look at your profile before it appears in the directory. You can keep editing it in the meantime.",
  "rv.rejected": "Your profile wasn't approved. Edit it and save to have it checked again.",
  "rv.rejected_contact_info":
    "Your profile seems to include a way to reach you outside Katarou, such as a username, phone number or address, even spelled out. Remove it and save to have it checked again.",
  "rv.rejected_dating":
    "Katarou is for language exchange, not dating. Remove anything about romance or finding a partner, then save to have it checked again.",
  "rv.rejected_commercial":
    "Your profile seems to advertise or sell something, such as paid lessons, products or investments. Remove it and save to have it checked again.",
  "rv.rejected_abusive":
    "Your profile has wording that isn't allowed here: hateful, threatening or sexual. Remove it and save to have it checked again.",
  "rv.rejected_off_topic":
    "We couldn't tell what you're looking for. Say which languages you'd like to practise and how, then save to have it checked again.",

  // Account state (TASK-16). Never says who reported or blocked anyone.
  "st.hidden":
    "A moderator is reviewing your account. Until they're done, your profile isn't in the directory and you can't send messages or send or accept contact requests. You don't need to do anything.",
  "st.paused":
    "A moderator is reviewing your account, so you can't send new contact requests for now. Your profile stays in the directory, and you can still message your contacts and accept requests. You don't need to do anything.",
  "st.returned":
    "Welcome back. Your profile left the directory because you hadn't used Katarou for 30 days. It's listed again from the directory's next update, within about an hour.",
  "st.returnedClose": "Close",
  "pr.nativesHintNew":
    "After your first save you can change these freely for {hours} hours, then once every {days} days.",
  "pr.nativesHintGrace":
    "You can change these freely until {until}. After that, the next change is possible from {next}, then once every {days} days.",
  "pr.nativesHintLocked": "You can change these again from {until}. Native languages can change once every {days} days.",
  "pr.nativesHintOpen": "Native languages can change once every {days} days, so saving a change starts a new wait.",
  "pr.nativesCooldownErr": "Native languages can't change again until {until}, so nothing was saved.",
  "pr.nativesCooldownErrNoDate": "Native languages can't change again yet, so nothing was saved.",
  "pr.nativesRestore": "Put them back to save your other changes",
  "ct.err.notApproved":
    "You can send requests once your profile has been checked and approved. Your profile page shows where it stands.",
  "ct.err.hidden":
    "A moderator is reviewing your account, so you can't send requests for now. Your profile page has the details.",
  "ct.err.paused":
    "Sending requests is paused while a moderator reviews your account. You can still message your contacts.",
  "ct.err.dailyLimit": "You've reached today's limit for contact requests. You can send more after midnight UTC.",
  "ct.err.pendingLimit":
    "New accounts can have only a few unanswered requests at once. Wait for some answers, or cancel one under Messages → Requests.",
  "ct.err.noCredits":
    "You have no contact requests left. Accepting requests and messaging your contacts are always free.",
  "ct.err.alreadySent": "You've already sent this member a request, so you can't send another.",
  "ct.err.notSent": "This request can't be sent.",
  "ct.err.sendFailed": "Couldn't send the request. Check your connection and try again.",
  "ct.err.acceptNotApproved":
    "Your profile needs approval before you can accept requests or suggest another time. Check your profile for details.",
  "ct.err.acceptHidden":
    "A moderator is reviewing your account. You can still decline, but accepting or suggesting another time is paused.",
  "ct.err.unavailable": "This request can't be accepted any more.",
  "ct.err.acceptFailed": "Couldn't accept the request. Check your connection and try again.",

  // Request credits (TASK-10): shown only while credits are required.
  "cr.left": "{n} requests left",
  "cr.leftOne": "1 request left",
  "cr.leftNone": "No requests left",
  "cr.updating": "Updating…",
  "cr.title": "Contact requests",
  "cr.blurb": "Sending a contact request uses one. Accepting requests and messaging your contacts are always free.",
  "cr.buy": "Get {requests} contact requests — ${usd}",
  "cr.buyOnce": "A one-time payment through Stripe. It never renews.",
  "cr.buyFree": "Accepting requests and chatting are always free.",
  "cr.opening": "Opening Stripe Checkout…",
  "cr.err.signIn": "Sign in again to buy contact requests.",
  "cr.err.off": "Contact requests are free right now, so there's nothing to buy.",
  "cr.err.noProfile": "Create your profile first. Then you can buy contact requests.",
  "cr.err.hold": "You can't buy contact requests while a moderator reviews your account.",
  "cr.err.notApproved":
    "You can buy contact requests once your profile has been checked and approved. Your profile page shows where it stands.",
  "cr.err.failed": "Couldn't open Stripe Checkout, and nothing was charged. Check your connection and try again.",
  "cr.err.offset": "Purchases are unavailable after a payment reversal. Contact support before buying another pack.",
  "cr.ret.waiting": "Checking your payment and request balance…",
  "cr.ret.refunded": "This payment was refunded. No contact requests remain from this pack.",
  "cr.ret.reversed": "This payment was reversed. No contact requests remain from this pack.",
  "cr.ret.arrived": "Payment received. {requests} contact requests were added to your account.",
  "cr.ret.arrivedOne": "Payment received. 1 contact request was added to your account.",
  "cr.ret.late":
    "We couldn't confirm the payment and balance yet. Check again before buying another pack.",
  "cr.ret.checkAgain": "Check again",
  "cr.ret.cancel": "Checkout was cancelled, and nothing was charged.",
  "cr.ret.close": "Close",

  // Messages
  "mg.title": "Conversations",
  "mg.encShort": "End-to-end encrypted",
  "mg.encrypted": "End-to-end encrypted",
  "mg.requests": "Contact requests",
  "mg.requestsTitle": "Contact requests",
  "mg.composer": "Message…",
  "mg.send": "Send",
  "mg.unread": "Unread",
  "mg.emptyTitle": "No conversations yet",
  "mg.emptyBody": "Send a contact request to a mutual match — once accepted, you'll talk here.",
  "mg.viewDir": "Browse the directory",
  "mg.select": "Select a conversation.",
  "mg.newTitle": "Request accepted",
  "mg.newBody": "Say hello and suggest a topic for your first exchange.",
  "mg.keyChanged":
    "{name}'s encryption key changed — likely a new device. Your conversation stays encrypted.",
  "mg.hiddenBody":
    "This message failed its integrity check, so it isn't shown. You can still report it from the ⋯ menu.",
  "mg.unreadableBody":
    "This message couldn't be read, so it isn't shown. If it worries you, report the profile from the ⋯ menu.",
  "mg.hiddenPreview": "Message not shown",
  "mg.tooLong": "That's longer than one message can be. Split it into two messages.",
  "mg.blockedBody":
    "You've blocked this member. Their new messages won't reach you, and your profile won't appear in their directory.",
  "mg.unblock": "Unblock",
  "mg.block": "Block",
  "mg.blockedComposer": "You can't send while blocked",
  "mg.sendFailed": "Couldn't send: {error}",
  "mg.notContacts": "You can message only accepted contacts. Send a request from the directory first.",
  "mg.hidden":
    "A moderator is reviewing your account, so you can't send messages for now. Your profile page has the details.",
  "mg.peerNotReady":
    "This person hasn't finished setting up secure messaging yet. Ask them to sign in once, then try again.",
  "mg.signInPrompt": "Sign in to send and receive messages.",
  "mg.needProfile.pre": "",
  "mg.needProfile.link": "Create your profile",
  "mg.needProfile.post": " to start messaging.",
  "mg.loading": "Loading…",

  "nudge.body":
    "A note on safety: scammers often bring up money, crypto or investments early. Never send money or gift cards to someone you met here.",
  "nudge.report": "Report this message",
  "nudge.dismiss": "Dismiss",

  "rp.menuMessage": "Report a message…",
  "rp.menuProfile": "Report profile",
  "rp.pickPrompt": "Choose the message you want to report.",
  "rp.pickCancel": "Cancel",
  "rp.titleMessage": "Report this message",
  "rp.titleProfile": "Report {name}",
  "rp.revealMessage":
    "If you send this report, the operator will see the text of this one message, that {name} sent it to you and when, and your reason and note. Nothing else in this conversation is revealed.",
  "rp.revealHidden":
    "This message failed its integrity check when it arrived, so it isn't shown. If you report it, the operator receives it exactly as it arrived and sees that {name} sent it to you and when, but won't be able to verify what it said. Nothing else in this conversation is revealed.",
  "rp.revealProfile":
    "The operator will see {name}'s profile and your reason and note. No messages are revealed.",
  "rp.reasonLabel": "What's wrong?",
  "rp.reason.scam": "A scam, or asking for money",
  "rp.reason.off_platform_solicitation": "Pushing to move to another app or site",
  "rp.reason.dating_harassment": "Flirting, romance or harassment",
  "rp.reason.spam": "Spam or advertising",
  "rp.reason.other": "Something else",
  "rp.noteLabel": "Note (optional)",
  "rp.noteHint": "Anything that would help the operator. Up to {max} characters.",
  "rp.send": "Send report",
  "rp.sending": "Sending…",
  "rp.cancel": "Cancel",
  "rp.sentTitle": "Report sent",
  "rp.sentBody": "Thank you. A person reviews every report. You don't need to do anything else.",
  "rp.close": "Close",
  "rp.limit": "You've sent {max} reports today, which is the daily limit. You can send more tomorrow.",
  "rp.failed": "Couldn't send the report: {error}",

  "req.incoming": "Incoming — {n}",
  "req.accept": "Accept",
  "req.decline": "Decline",
  "req.declineNote": "Declining doesn't notify them",
  "req.sent": "Sent",
  "req.pending": "Pending",
  "req.cancel": "Cancel",
  "req.declinedH": "Declined requests",
  "req.declinedTag": "Declined",

  // Profile validation (codes from PROFILE_VALIDATION_CODES in packages/shared)
  "validation.handle_format":
    "Handle must be 3–20 characters: lowercase a–z, digits 0–9, and underscore.",
  "validation.display_name_required": "Enter a name to show on your profile.",
  "validation.display_name_too_long": "Name can be at most 50 characters.",
  "validation.bio_too_long": "About you can be at most 1000 characters.",
  "validation.country_format": "Country must be a two-letter code (ISO 3166-1), e.g. JP.",
  "validation.timezone_invalid": "Enter a valid timezone, e.g. Asia/Tokyo.",
  "validation.language_unknown": "That isn't a language we recognize.",
  "validation.native_required": "Pick at least one native language.",
  "validation.native_too_many": "Pick at most four native languages.",
  "validation.learning_required": "Pick at least one language to learn.",
  "validation.learning_too_many": "Pick at most six languages to learn.",
  "validation.text_has_link":
    "Remove the link from your name or About you. You can share links in a message once you're connected.",
  "validation.text_has_phone":
    "Remove the phone number from your name or About you. You can share it in a message once you're connected.",
  "validation.text_has_contact":
    "Remove the app ID or \"add me\" from your name or About you. Mentioning an app is fine; share your ID in a message once you're connected.",
  "validation.generic": "That value isn't valid.",

  // /admin (TASK-7): the operator's moderation page. Not in the nav.
  "adm.title": "Administration",
  "stats.tab": "Exchange activity",
  "stats.days": "{n} days",
  "stats.utc": "UTC, including today so far",
  "stats.since": "Activity tracking began {date} UTC. Earlier dates are shaded and excluded from totals.",
  "stats.active": "Active members",
  "stats.listed": "Listed and active within {n} days",
  "stats.mutual": "Reciprocal match",
  "stats.ofActive": "{pct} of active members",
  "stats.overlap": "Shared hours",
  "stats.withHours": "{n} could compare schedules",
  "stats.conversations": "Two-way chats",
  "stats.bothSent": "Both partners sent messages",
  "stats.priorCount": "Previous period · {n}",
  "stats.chatNote": "The first three counts describe the directory now. Each chat counts once if both partners sent messages during the period. A chat or agreement cannot confirm that a session took place.",
  "stats.daily": "Daily activity",
  "stats.paid": "Credits required",
  "stats.free": "Free introductions",
  "stats.noData": "No data",
  "stats.compare": "Changes compare totals with {dates} UTC. Today is still in progress.",
  "stats.noPrior": "Changes will appear when a full previous period is available.",
  "stats.introductions": "Introductions",
  "stats.exchanges": "Exchange proposals",
  "stats.credits": "Request credits",
  "stats.sent": "Requests sent",
  "stats.accepted": "Accepted",
  "stats.declined": "Declined",
  "stats.expired": "Expired",
  "stats.withdrawn": "Withdrawn",
  "stats.proposed": "Proposals sent",
  "stats.countered": "New times suggested",
  "stats.agreed": "Agreements",
  "stats.purchases": "Packs bought",
  "stats.purchased": "Credits bought",
  "stats.spent": "Credits spent",
  "stats.reversed": "Credits reversed",
  "stats.eventsNote": "Select a row to see its daily counts. Each event counts on its own date. Proposals are included in requests, and agreements in acceptances. Purchases exclude grants. Reversals include refunds and disputes.",
  "stats.pairs": "Language pairs",
  "stats.language": "Filter by language",
  "stats.all": "All languages",
  "stats.gaps": "Pairs with unmatched members",
  "stats.pairsNote": "Members can appear in several pairs. A match means each speaks the language the other is learning. “Hours” means both shared their schedules. “Overlap” means they have time in the next seven days for a session that fits both of their preferred lengths.",
  "stats.direction": "Speaks → Learning",
  "stats.members": "Active",
  "stats.matched": "Matched",
  "stats.scheduled": "Hours",
  "stats.compatible": "Overlap",
  "stats.more": "Show more pairs ({n} left)",
  "stats.noPairs": "No active language pairs in this period.",
  "stats.noGaps": "No pairs with unmatched members in this selection.",
  "adm.notAdmin": "This page isn't available.",
  "adm.signIn": "Sign in with the operator account to use this page.",
  "adm.loading": "Loading…",
  "adm.mfaTitle": "Second factor",
  "adm.mfaEnrollBody":
    "Moderation needs a second factor. Scan this code with an authenticator app, or type the key into it, then enter the 6-digit code it shows.",
  "adm.mfaKey": "Key",
  "adm.mfaVerifyBody": "Enter the 6-digit code from your authenticator app.",
  "adm.mfaCode": "Code",
  "adm.mfaSubmit": "Verify",
  "adm.mfaWrong": "That code didn't work. Codes change every 30 seconds; enter the current one.",
  "adm.mfaFailed": "Couldn't set up the second factor. Reload the page and try again.",
  "adm.tabQueue": "Queue ({n})",
  "adm.tabHistory": "History",
  "adm.refresh": "Refresh",
  "adm.queueEmpty": "Nothing to review.",
  "adm.loadFailed": "Couldn't load this. Check your connection and try Refresh.",
  "adm.deletedAccount": "Deleted account",
  "adm.deletedKept.open_reports":
    "Deleted on {date} with open reports. Email and card hashes are held for review for up to a year. Closing this review leaves existing bans in place.",
  "adm.deletedKept.moderation_hold":
    "Deleted on {date} while hidden or paused. Email and card hashes are held for review for up to a year. Closing this review leaves existing bans in place.",
  "adm.release": "Close without a ban",
  "adm.deletedNoHash":
    "Deleted. No email hash is on file, so a ban resolves its reports but can't stop the address signing up again.",
  "adm.bannedOn": "Banned on {date}. The account is deleted; its reports and the audit log stay.",
  "adm.joined": "Joined {date}",
  "adm.lastActive": "Active {date}",
  "adm.vis.public": "Public profile",
  "adm.vis.members": "Members-only profile",
  "adm.vis.hidden": "Hidden by the member",
  "adm.badgeReports": "Open reports: {n}",
  "adm.badgeFlagged": "Flagged: {reason}",
  "adm.badgeRejected": "Rejected: {reason}",
  "adm.badgePending": "Waiting for screening",
  "adm.badgeHidden": "Hidden",
  "adm.badgeAutoHidden": "Hidden automatically",
  "adm.badgePaused": "Requests paused",
  "adm.badgeAutoPaused": "Requests paused automatically",
  "adm.why.none": "no reason given",
  "adm.why.contact_info": "contact details",
  "adm.why.dating": "dating",
  "adm.why.commercial": "advertising or selling",
  "adm.why.abusive": "abusive wording",
  "adm.why.off_topic": "off topic or nonsense",
  "adm.why.screener_directed": "text aimed at the screener",
  "adm.why.unclear": "the screener was unsure",
  "adm.why.invalid_response": "the screener gave no usable answer",
  "adm.why.triage_unavailable": "the screener was unavailable",
  "adm.why.intake_missing": "no note to moderators yet",
  "adm.why.daily_limit": "daily screening limit",
  "adm.displayName": "Display name",
  "adm.bio": "Bio",
  "adm.intakeNote": "Note to moderators",
  "adm.empty": "(empty)",
  "adm.reportLine": "{reason} · {kind} report · from {reporter} · {date}",
  "adm.kind.message": "message",
  "adm.kind.profile": "profile",
  "adm.reporterNote": "Reporter's note",
  "adm.proofVerified": "Verified: the reported member sent exactly this text.",
  "adm.proofMismatch":
    "Not verified. This proves only that the reported member sent the reporter some message at {time}. The text below is the reporter's claim and may have been altered.",
  "adm.proofNone":
    "Not verified. This proves nothing about the message. The text below is the reporter's claim and may have been altered.",
  "adm.undecodable": "The revealed bytes aren't valid text.",
  "adm.dismiss": "Dismiss",
  "adm.status.open": "Open",
  "adm.status.dismissed": "Dismissed",
  "adm.status.hidden": "Resolved: hidden",
  "adm.status.banned": "Resolved: banned",
  "adm.noteLabel": "Note for the audit log (optional)",
  "adm.approve": "Approve profile",
  "adm.rejectAs": "Reject as…",
  "adm.hide": "Hide profile",
  "adm.keepHidden": "Keep hidden",
  "adm.unhide": "Unhide",
  "adm.pause": "Pause requests",
  "adm.keepPaused": "Keep paused",
  "adm.unpause": "Unpause requests",
  "adm.ban": "Ban…",
  "adm.record": "Full record",
  "adm.err.not_admin": "Your session no longer counts as an admin session. Reload the page and verify again.",
  "adm.err.report_not_open": "This report was already resolved. Refresh to see the current queue.",
  "adm.err.invalid_decision": "That decision isn't allowed.",
  "adm.err.unknown_member": "This member no longer exists.",
  "adm.err.profile_changed": "The member changed their profile after you loaded it. Refresh and read it again.",
  "adm.err.cannot_ban_self": "You can't ban your own account.",
  "adm.err.failed": "That didn't work. Check your connection and try again.",
  "adm.banTitle": "Ban {who}?",
  "adm.banWhat": "This:",
  "adm.ban1": "deletes the account, with its profile, keys and pending requests",
  "adm.ban2": "blocks signups with this email address and purchases with any cards on file",
  "adm.ban3": "marks the open reports about it as banned",
  "adm.banKept": "Reports and the audit log stay.",
  "adm.banReason": "Reason (kept in the audit log)",
  "adm.banConfirm": "Ban and delete",
  "adm.banning": "Banning…",
  "adm.cancel": "Cancel",
  "adm.banDeleteFailed":
    "The ban is recorded and the email is blocked, but the account wasn't deleted. Ban again to retry.",
  "adm.banNoHash": "Banned. No email hash was on file, so this address could sign up again.",
  "adm.lookup": "Find a member",
  "adm.lookupHint": "Handle, or the account id for a deleted account",
  "adm.lookupGo": "Open",
  "adm.lookupNone": "No member has that handle.",
  "adm.recentTitle": "Recent actions",
  "adm.colWhen": "When",
  "adm.colAction": "Action",
  "adm.colMember": "Member",
  "adm.colBy": "By",
  "adm.colNote": "Note",
  "adm.auto": "automatic",
  "adm.action.hide": "Hid",
  "adm.action.unhide": "Unhid",
  "adm.action.pause": "Paused requests",
  "adm.action.unpause": "Unpaused requests",
  "adm.action.ban": "Banned",
  "adm.action.approve": "Approved",
  "adm.action.flag": "Flagged",
  "adm.action.reject": "Rejected",
  "adm.action.dismiss": "Dismissed a report",
  "adm.action.release": "Closed a deleted account without a ban",
  "adm.recordReports": "Reports about this account ({n})",
  "adm.recordAudit": "Audit log ({n})",
  "adm.none": "None.",
  "adm.back": "Back to the queue",

  // Privacy and Terms (TASK-20). Facts that are not words (operator, age,
  // credit pack, links) come from legal/legal.ts. No product name in here.
  "ft.privacy": "Privacy and Terms",
  "ft.source": "Source code",
  "si.terms.pre": "By signing in you confirm you're {age} or older and agree to the ",
  "si.terms.link": "Privacy and Terms",
  "si.terms.post": ".",
  "pr.screenMore": "How screening works",
  "lg.title": "Privacy and Terms",
  "lg.updated": "Last updated {date}",
  "lg.intro":
    "What this site does with your information, and the rules for using it, in plain words. Where something has a limit, this page says so.",
  "lg.tbd": "[to be confirmed before launch]",
  "lg.short.title": "The short version",
  "lg.short.1":
    "Your messages are end-to-end encrypted. We can't read them unless the person you wrote to reports a specific message.",
  "lg.short.2":
    "A public profile is public: anyone can see it and copy it. A members-only profile can be seen by anyone who signs up, which is not the same as private.",
  "lg.short.3":
    "Profile text and your note to moderators are checked automatically for spam and scams, with Anthropic's Claude.",
  "lg.short.4": "No ads, no analytics, no tracking cookies.",
  "lg.short.5": "You can delete your account yourself, at any time, from your profile.",
  "lg.part.privacy": "Privacy",
  "lg.part.terms": "Terms of use",

  "lg.keep.title": "What we keep about you",
  "lg.keep.intro": "To run the service, our database holds:",
  "lg.keep.1": "your email address for sign-in, enforcing bans and optional request notifications",
  "lg.keep.2":
    "your profile: handle, display name, bio, languages and levels and the other fields you fill in, and who may see it",
  "lg.keep.3":
    "your note to moderators, the result of its automatic check, and moderation records such as holds, reports and decisions",
  "lg.keep.4":
    "your recent activity. The directory shows a broad range such as “active in the last week” and drops inactive listings after 30 days",
  "lg.keep.5":
    "for messaging: your public encryption keys, your contact requests, proposed session times, language splits, formats and frequency, contacts and blocks, and who sent a message to whom and when, but not what it says",
  "lg.keep.6": "if request credits are turned on, your purchases and credit balance",
  "lg.keep.7": "to count two-way chats, a daily record of which side sent a message in each conversation. We remove these records after 60 days or when the contact record is deleted. The activity report shows totals only",
  "lg.keep.outro":
    "We don't sell any of this, and we share it only with the services listed below, which run parts of the site for us, or when the law requires it.",

  "lg.vis.title": "Who can see your profile",
  "lg.vis.public":
    "Public: anyone on the internet, without signing in. The directory is published as a file anyone can download, so a public profile can be copied, saved and indexed by others. Don't put anything in it you wouldn't want public.",
  "lg.vis.members":
    "Members only: anyone who is signed in. This is accountability, not secrecy. Anyone can sign up, and any member can download the members' directory. What it changes is that every viewer has an account that can be banned. Your practice times and preferences are included only in this members’ directory, even if your profile is public.",
  "lg.vis.hidden": "Hidden: not in the directory. People you're already talking to can still message you.",
  "lg.vis.delay":
    "Changes take time to reach everyone. The directory is rebuilt about every half hour and browsers may keep a copy for up to another half hour, so a change of visibility, an edit or a deletion can take about an hour to show everywhere. Copies other people have already saved don't change.",

  "lg.msg.title": "Messages",
  "lg.msg.e2ee":
    "Messages are end-to-end encrypted with libsignal, the open-source library behind the Signal protocol, so only you and the person you're writing to can read them. The server keeps a message, encrypted, only until the other person's device collects it, and then deletes it.",
  "lg.msg.meta":
    "What the server does see: who sent a message to whom, when, and roughly how long it is. It never sees what a message says unless the recipient reports that message.",
  "lg.msg.device":
    "Your keys and your message history are kept in this browser, on this one device. If you clear this site's data, or move to another browser or device, you get new keys: earlier messages can't be read there, and the people you talk to see that your keys changed. We can't restore lost messages, because we never had them.",

  "lg.rep.title": "Reporting",
  "lg.rep.what":
    "You can report a profile, or a message you received. Reporting a message sends us the text of that one message and a cryptographic proof that lets us check it really came from the sender at that time. Nothing else from the conversation is sent: not your other messages, and not theirs.",
  "lg.rep.who":
    "Moderators see who filed a report. The person you report is never told who reported them, and nothing they see mentions reports.",
  "lg.rep.keep": "Reports and moderation records are kept, including after an account is deleted, so a decision can still be made.",

  "lg.scr.title": "Automatic screening",
  "lg.scr.what":
    "Before a profile appears in the directory, and whenever its text changes, its display name, bio and your note to moderators are checked for spam, scams and dating approaches. Simple rules come first. Then the text is sent to Claude Haiku 5.5, an AI model made by Anthropic, through Anthropic's API.",
  "lg.scr.sent":
    "Only those three pieces of text are sent: no account id, handle, email address or messages. Your messages are never screened.",
  "lg.scr.anthropic":
    "Anthropic doesn't train its models on what we send, and deletes it within 30 days, unless it needs to keep it longer to enforce its usage policy or the law requires it.",
  "lg.scr.terms": "Anthropic's commercial terms",
  "lg.scr.retention": "How long Anthropic keeps API data",
  "lg.scr.result":
    "We keep the outcome (approved, waiting for a moderator, or not approved with a reason), a fingerprint (hash) of the text that was checked, and a log of checks (time, model, outcome) to limit how often a profile is checked. All of it is deleted with your account.",
  "lg.scr.human":
    "If your profile isn't approved, the profile page says why and how to fix it. A profile the check is unsure about waits for a moderator, who reads the same text.",

  "lg.auth.title": "Signing in",
  "lg.auth.email":
    "You sign in with a link sent to your email address, so there's no password to leak. Sign-in emails are sent by Resend.",
  "lg.auth.turnstile":
    "The sign-in page runs Cloudflare Turnstile to check that a real browser, not a bot, is asking for a link. Turnstile looks at signals such as your IP address and browser. Cloudflare says it uses them for bot detection, not to identify you or target ads.",
  "lg.auth.refuse":
    "We don't create accounts for disposable addresses or addresses that are banned or under review after deletion. We keep a keyed hash of your email address while your account is open to apply these restrictions across aliases.",

  "lg.blk.title": "Blocking",
  "lg.blk.body":
    "Blocking stops someone from contacting you: the server refuses their requests and messages. It doesn't stop them from seeing your profile if it's public or members-only, because they could see it signed out or with another account anyway. Leaving them out of your own directory view is a convenience on your device, not a protection.",

  "lg.local.title": "What this site keeps in your browser",
  "lg.local.body":
    "Your sign-in session, your language choice, your encryption keys and message history, and a copy of the directory. There are no advertising or analytics cookies and no tracking pixels. When you delete your account, we also try to clear messaging data and the directory copy from that browser. If cleanup is incomplete, clear the site's data in your browser settings.",

  "lg.del.title": "Deleting your account",
  "lg.del.how": "Go to Your profile, choose Delete account, and confirm. It happens straight away and can't be undone.",
  "lg.del.removed":
    "This removes your profile (it leaves the directory within about an hour), your note to moderators and its screening results, your encryption keys on the server, your contact requests, proposed session times, language splits, formats and frequency, contacts and blocks, your request credits and their history, the record of your credit purchases, and messages still waiting on the server. Your browser also attempts to delete your message history and keys. Other browsers you used keep theirs until you clear them.",
  "lg.del.kept":
    "Activity totals without account identifiers remain after deletion. Delivered messages stay on the other person's device. We also keep reports and moderation records about the account. A salted hash of your handle is kept for 6 months, so nobody else can take it straight away. If the account had an open report or a moderation hold, salted hashes of your email address and of any card you paid with are kept for 1 year or until a decision, so a ban can still apply. You cannot register again with that address during the hold. For each delivered pack we keep a keyed hash of the Checkout session ID, without an account link, to prevent duplicate processing.",

  "lg.svc.title": "Services that run parts of the site",
  "lg.svc.supabase": "Supabase hosts the database, sign-in and the server functions.",
  "lg.svc.anthropic": "Anthropic screens profile text, as described above.",
  "lg.svc.cloudflare": "Cloudflare runs Turnstile on the sign-in page.",
  "lg.svc.resend": "Resend sends sign-in emails and optional request notifications. Notifications contain no profile or message text.",
  "lg.svc.stripe":
    "Stripe takes payments, only if request credits are turned on. Your card details go to Stripe, never to us.",
  "lg.svc.host":
    "The site's files are served by a web host, which sees your IP address when you load a page, like any website.",
  "lg.svc.policy": "Privacy policy",
  "lg.svc.abroad": "These services may handle data outside your country.",

  "lg.rights.title": "Your choices",
  "lg.rights.body":
    "You can see and change your profile at any time, hide it, and delete your account yourself. For anything else, such as a copy of what we hold about you or a correction, write to the contact address at the end of this page.",

  "lg.age.title": "Who can use it",
  "lg.age.body":
    "You must be {age} or older. Use one account, and describe yourself honestly, including the languages you speak and are learning.",

  "lg.use.title": "What it's for",
  "lg.use.intro": "This is a directory for finding language exchange partners. Don't use it for:",
  "lg.use.1": "dating or romance",
  "lg.use.2": "selling, advertising or recruiting",
  "lg.use.3": "asking anyone for money, gifts, crypto or investments",
  "lg.use.4": "harassment, hate or sexual content",
  "lg.use.5": "collecting members' profiles to contact them elsewhere or to publish them",
  "lg.use.6": "getting round a block, a hold or a ban, for example with another account",

  "lg.mod.title": "Moderation",
  "lg.mod.body":
    "Some limits apply automatically to keep scams out: new profiles wait for screening, contact requests have daily limits, and an account that collects several blocks or reports may have its requests paused or its profile hidden until a moderator looks at it. A moderator can also hide a profile, pause requests or ban an account. A ban deletes the account and keeps salted hashes of its email address and of any card it paid with, so it can't sign up or buy credits again.",

  "lg.cr.title": "Request credits",
  "lg.cr.now":
    "When contact requests are free, you need no credits. When credits are required, the following terms apply.",
  "lg.cr.1": "Credits come in a pack: {usd} USD for {requests} contact requests, bought once through Stripe. It isn't a subscription.",
  "lg.cr.2": "Sending a contact request uses one credit. Credits aren't refunded when a request is declined or not answered.",
  "lg.cr.3":
    "If a payment is refunded or disputed, the credits it bought are removed. A disputed payment also pauses the account's requests until a moderator looks at it.",
  "lg.cr.4":
    "We keep a salted hash of the card's fingerprint, never the card number, so that a banned person can't buy credits.",
  "lg.cr.5": "Unused credits are deleted with your account and aren't refunded.",

  "lg.source.title": "Web app source code",
  "lg.source.license": "The web app is available under the GNU Affero General Public License, version 3 only (AGPL-3.0-only).",
  "lg.source.link": "View the source code on GitHub",

  "lg.misc.title": "The small print",
  "lg.misc.asis":
    "This service is run by a small operator and provided as it is, without a guarantee that it will always be available or free of errors. We may change it or stop it.",
  "lg.misc.changes": "When this page changes, the date at the top changes too.",
  "lg.misc.law": "These terms are governed by {law}.",

  "lg.who.title": "Who runs this",
  "lg.who.body": "This service is run by {name}.",
  "lg.who.contact.pre": "For questions about privacy, requests about your data, or to report abuse, write to ",
  "lg.who.contact.post": ".",
} as const;

export type MessageKey = keyof typeof en;

// TODO(native-review): copy is drawn from the blessed design prototype but is
// still machine-drafted — have a native speaker approve before public launch.
const ja = {
  "ex.propose": "練習を提案",
  "ex.paid": " · 1クレジット",
  "ex.with": "{name}さんとの練習",
  "ex.session": "日時を提案",
  "ex.later": "チャットで相談",
  "ex.plain": "リクエストを送り、承認されたらチャットで詳しい内容を相談できます。",
  "ex.once": "今回のみ",
  "ex.languages": "練習する言語",
  "ex.yourTime": "初回の日時 · {zone}",
  "ex.shared": "共通の開始時刻",
  "ex.custom": "別の日時を指定",
  "ex.date": "日付",
  "ex.choose": "時刻を選択",
  "ex.otherDay": "別の日を選択",
  "ex.privacy": "提案はお二人に表示され、リクエストと一緒にサーバーに保存されます。エンドツーエンド暗号化の対象はチャットのメッセージのみです。",
  "ex.send": "提案を送信",
  "ex.review": "提案を確認",
  "ex.suggest": "別の日時を提案",
  "ex.sendTime": "変更案を送信",
  "ex.accept": "提案を承認",
  "ex.free": "日時の変更は無料です。辞退すると、どちらからも再度リクエストを送れません。",
  "ex.closed": "提案終了",
  "ex.awaiting": "返事待ち",
  "ex.withdraw": "リクエストを取り消す",
  "ex.newTime": "新しい日時の提案",
  "ex.agreed": "合意した練習予定",
  "ex.invalid": "言語を確認し、これからの日時を選んでください。",
  "ex.stale": "提案が変更されたか、現在は利用できません。再読み込みしてください。",
  "ex.past": "この日時は過ぎています。別の日時を提案できます。",
  "ex.failed": "リクエストを更新できませんでした。接続を確認してもう一度お試しください。",

  "match.more": "絞り込み条件を追加",
  "match.less": "絞り込み条件を閉じる",
  "practice.title": "パートナー探し",
  "practice.looking": "パートナーを募集中",
  "practice.pauseHint": "オフにすると一覧から外れ、新しいリクエストの受付を停止します。今の相手とのやりとりは続けられます。",
  "practice.mail": "新規・承認されたリクエストをメールで知らせる",
  "practice.mailHint": "通知は1時間に1回まで。ここでいつでもオフにできます。",
  "practice.weeklyHours": "練習できる時間と希望",
  "practice.private": "任意です。掲載中は、公開プロフィールでもこの情報はサインイン済みのメンバーだけに表示されます。ご自身のタイムゾーンで入力してください。",
  "practice.needZone": "上のタイムゾーンを選んでから時間帯を設定してください。",
  "practice.invalid": "練習時間と希望を確認してください。",
  "practice.loadError": "プロフィール設定を読み込めませんでした。再読み込みしてください。",
  "practice.day": "曜日",
  "practice.from": "開始時刻",
  "practice.until": "終了時刻",
  "practice.remove": "時間帯を削除",
  "practice.add": "＋ 練習時間を追加",
  "practice.voice": "音声",
  "practice.video": "ビデオ",
  "practice.text": "テキスト",
  "practice.inPerson": "対面",
  "practice.frequency": "頻度",
  "practice.duration": "練習時間",
  "practice.any": "こだわらない",
  "practice.occasional": "時々",
  "practice.weekly": "週1回",
  "practice.twice": "週2回",
  "practice.often": "週3回以上",
  "practice.minutes": "{n}分",
  "match.activity": "最終利用",
  "match.day": "24時間以内に利用",
  "match.week": "1週間以内に利用",
  "match.fortnight": "2週間以内に利用",
  "match.month": "30日以内に利用",
  "match.showWeek": "7日以内",
  "match.showFortnight": "14日以内",
  "match.showMonth": "30日以内",
  "match.format": "練習方法",
  "match.overlap": "時間が合う人のみ",
  "match.noOverlap": "今後7日間に練習できる共通の時間はありません",
  "match.shared": "共通の時間帯 · {zone}",
  "match.paused": "現在、一覧には載っていません。",
  "match.manage": "希望を編集",
  "match.cost": "リクエスト · 1クレジット",
  "match.again": "リクエストを再読み込み",
  "match.loadError": "リクエストまたは残高を確認できませんでした。",
  "match.changed": "料金が変更されました。確認してから再度送ってください。",
  "match.unavailable": "このリクエストは送信できません。クレジットは消費されませんでした。",
  "match.closed": "リクエスト済み",
  "match.expiry": "保留中のリクエストは、日時を変更しても最初の送信から7日で期限切れになります。",

  "nav.directory": "ディレクトリ",
  "nav.messages": "メッセージ",
  "nav.profile": "プロフィール",
  "nav.signout": "サインアウト",
  "nav.signin": "サインイン",

  "dir.guestBanner":
    "ゲスト表示です。ハンドルと自己紹介の全文、連絡リクエストにはサインインが必要です。",
  "dir.seeFull": "サインインして全文",
  "dir.offlineBanner":
    "オフライン — {min}分前に取得した一覧を表示中。検索はこの端末内で動作します。",
  "dir.createProfile.pre": "",
  "dir.createProfile.link": "プロフィールを作成",
  "dir.createProfile.post": "すると、相互マッチによるおすすめ順が有効になり、ディレクトリに表示されます。",
  "dir.filterSpeak": "話せる言語",
  "dir.filterLearn": "学習中の言語",
  "dir.filterLevel": "最低レベル",
  "dir.filterSearch": "自己紹介を検索",
  "dir.searchPlaceholder": "例：映画、エンジニア、大阪…",
  "dir.filterAny": "すべて",
  "dir.mutualOnly": "相互マッチのみ",
  "dir.requestContact": "連絡リクエスト",
  "dir.mutual": "相互マッチ",
  "dir.metaProfiles": "{count}人のプロフィール",
  "dir.metaMutual": "相互マッチ {count}人を表示中",
  "dir.metaUpdatedNow": "たった今更新",
  "dir.metaUpdated": "{min}分前に更新",
  "dir.metaUpdatedOffline": "{min}分前に更新（オフライン）",
  "dir.metaDevice": "検索はこの端末内で実行されます",
  "dir.emptyTitle": "一致するメンバーがいません",
  "dir.emptyBody": "レベルの下限を外すか、検索語を変えてみてください。",
  "dir.clearFilters": "フィルタをクリア",
  "dir.loadError": "ディレクトリを読み込めませんでした：{error}",

  "card.message": "メッセージ",
  "card.requested": "申請済み",
  "card.acceptRequest": "承認する",
  "card.speaks": "{lang}を話す",
  "card.learning": "{lang}を学習中",

  "si.title": "サインイン",
  "si.blurb":
    "パスワードはありません。メールに一度だけ使えるサインインリンクをお送りします。リンクの有効期限は15分です。",
  "si.email": "メールアドレス",
  "si.send": "サインインリンクを送る",
  "si.sending": "送信中…",
  "si.retry": "もう一度送る",
  "si.newAcct": "アカウントがなければ、このアドレスで新規作成されます。",
  "si.sentTitle": "リンクを送信しました",
  "si.sentBody": "{email} 宛のメールを開き、リンクをタップしてください。15分間有効です。",
  "si.notArrived": "届かない場合：",
  "si.resend": "再送信",
  "si.useAnother": "別のアドレスを使う",
  "si.errBanner": "送信できませんでした。接続を確認して、もう一度お試しください。",
  // TODO(native-review)
  "si.refused": "このメールアドレスではアカウントを作成できません。別のアドレスをお使いください。",
  // TODO(native-review)
  "si.captchaFailed": "ブラウザを確認できませんでした。ページを再読み込みして、もう一度お試しください。",

  "pr.signInPrompt": "プロフィールを編集するにはサインインしてください。",
  "pr.loading": "プロフィールを読み込んでいます…",
  "pr.title": "プロフィール",
  "pr.saved": "保存しました",
  "pr.errCount": "{n}件の入力を確認してください",
  "pr.handle": "ハンドル",
  "pr.handleHint": "半角英数字と _ のみ・あとから変更できます",
  "pr.handleTaken": "このハンドルは既に使われています。",
  // TODO(native-review): da.* and dir.accountDeleted
  "da.title": "アカウントの削除",
  "da.blurb": "Katarouからプロフィールとメッセージ用の鍵を削除します。元に戻すことはできません。",
  "da.open": "アカウントを削除…",
  "da.dialogTitle": "アカウントを削除しますか？",
  "da.removedLabel": "削除されるもの：",
  "da.removed1":
    "プロフィール（次回の更新、約1時間以内にディレクトリから消えます）と、モデレーターへのひとこと、自動確認の結果",
  "da.removed2": "サーバー上の暗号鍵と、保留中のコンタクトリクエスト",
  "da.removed3": "サーバー上でまだ配信を待っている、あなた宛て・あなたからのメッセージ",
  "da.removed4": "このブラウザにあるメッセージ履歴と鍵",
  "da.removedCredits": "未使用のコンタクト申請クレジット（{n}件）。返金はされません",
  "da.unknownCredits": "未使用のコンタクト申請クレジットがあれば、すべて失われます。返金はされません",
  "da.removedPurchases": "クレジット購入の記録（支払いの記録はStripeにも残ります）",
  "da.keptLabel": "削除されないもの：",
  "da.kept1": "すでに届いたメッセージ（相手の端末に残ります）",
  "da.kept2": "このアカウントに関する通報とモデレーションの記録",
  "da.keptPayment": "購入済みのパックの重複処理を防ぐための一方向のコード（アカウントとの紐付けなし）",
  "da.handleHeld": "あなたのハンドルは、6か月間ほかの人が使えません。",
  "da.final": "元に戻すことはできません。再びKatarouを使うには、新しいメンバーとして登録します。",
  "da.cancel": "キャンセル",
  "da.confirm": "アカウントを削除する",
  "da.deleting": "削除しています…",
  "da.failed": "アカウントを削除できませんでした。接続を確認して、もう一度お試しください。",
  "dir.accountDeleted": "アカウントを削除しました。",
  "dir.cleanupPending": "アカウントを削除しました。このブラウザにデータが残っている可能性があります。Katarouのタブをすべて閉じ、ブラウザの設定でこのサイトのデータを消去してください。",
  "pr.name": "表示名",
  "pr.nameHint": "本名でなくて構いません",
  "pr.bio": "自己紹介",
  "pr.bioErr": "{max}字以内で入力してください。",
  // TODO(native-review): pr.bioHint, pr.bioPlaceholder, pr.noPhotos (TASK-2).
  "pr.bioHint": "{max}字以内で：何を、なぜ勉強しているか。話したい話題。どのくらいの頻度で話したいか。",
  "pr.bioPlaceholder":
    "旅行のためにスペイン語を勉強中（A2くらい）。料理、サッカー、ポッドキャストが好きです。週に1〜2回、こちらの夜に30分ほど話せたらうれしいです。",
  "pr.noPhotos":
    "プロフィール写真はありません。ここは語学を練習する場所で、出会いの場ではないからです。顔写真も一切保存しません。あなたを紹介するのは自己紹介文です。",
  "pr.country": "国・地域",
  "pr.countryNone": "—",
  "pr.tz": "タイムゾーン",
  "pr.tzNone": "—",
  "pr.natives": "母語（複数選択可）",
  "pr.learn": "学習中の言語とレベル",
  "pr.addLang": "言語を追加",
  "pr.vis": "公開範囲",
  "pr.visPublic": "公開",
  "pr.visPublicDesc": "サインインしていない人を含め、すべての人に表示されます。",
  "pr.visMembers": "メンバーのみ",
  "pr.visMembersDesc": "サインイン済みのメンバーにだけ表示されます。",
  "pr.visHidden": "非表示",
  "pr.visHiddenDesc": "ディレクトリに載りません。進行中の会話はそのまま続けられます。",
  "pr.save": "保存する",
  "pr.savedJustNow": "最終保存 たった今",
  "pr.fixErrors": "エラーを解消すると保存できます",
  // TODO(native-review): pr.intake*, pr.screenNotice and rv.*
  "pr.intake": "モデレーターへのひとこと",
  "pr.intakeOptional": "（任意）",
  "pr.intakeHint":
    "どの言語を、どんなふうに練習したいかを2〜3文で（どの言語でも構いません）。モデレーターだけが読み、プロフィールには表示されません。",
  "pr.intakeErr": "プロフィールを確認できるよう、短いひとこと（{max}字以内）を書いてください。",
  "pr.screenNotice":
    "プロフィールがディレクトリに載る前に、プロフィールの文章とモデレーターへのひとことは、スパムや詐欺がないか自動で確認されます。メッセージはエンドツーエンドで暗号化されており、この確認の対象にはなりません。",
  "rv.checking": "プロフィールを確認しています…",
  "rv.approved":
    "プロフィールは確認を通過しました。非表示にしていなければ、次回の更新（約1時間以内）でディレクトリに載ります。",
  "rv.pending": "プロフィールは確認待ちのため、まだディレクトリに載っていません。通常は数分で終わります。",
  "rv.dailyLimit":
    "今日はプロフィールを何度も変更したため、次の確認は1日以内に行われます。それまではディレクトリに載りません。",
  "rv.intakeMissing": "プロフィールを確認できるよう、モデレーターへのひとことを書いて保存してください。",
  "rv.flagged": "ディレクトリに載る前に、モデレーターがプロフィールを確認します。その間も編集できます。",
  "rv.rejected": "プロフィールは承認されませんでした。編集して保存すると、もう一度確認されます。",
  "rv.rejected_contact_info":
    "Katarouの外で連絡を取る方法（ユーザー名、電話番号、アドレスなど。言葉で書いたものも含む）が含まれているようです。削除して保存すると、もう一度確認されます。",
  "rv.rejected_dating":
    "Katarouは言語交換のための場所で、出会いを目的には使えません。恋愛や交際相手探しに関する内容を削除して保存すると、もう一度確認されます。",
  "rv.rejected_commercial":
    "有料レッスン、商品、投資など、宣伝や販売の内容が含まれているようです。削除して保存すると、もう一度確認されます。",
  "rv.rejected_abusive":
    "ここでは使えない表現（差別的、脅迫的、性的なもの）が含まれています。削除して保存すると、もう一度確認されます。",
  "rv.rejected_off_topic":
    "何を求めているのかが分かりませんでした。どの言語をどのように練習したいかを書いて保存すると、もう一度確認されます。",

  // TODO(native-review): st.*, pr.natives*, ct.err.* and mg.hidden (TASK-16)
  "st.hidden":
    "モデレーターがアカウントを確認しています。確認が終わるまで、プロフィールはディレクトリに載らず、メッセージの送信やコンタクト申請の送信・承認はできません。対応は必要ありません。",
  "st.paused":
    "モデレーターがアカウントを確認しているため、今は新しいコンタクト申請を送れません。プロフィールはディレクトリに載ったままで、コンタクトへのメッセージや申請の承認はこれまでどおりできます。対応は必要ありません。",
  "st.returned":
    "おかえりなさい。30日間Katarouを使っていなかったため、プロフィールはディレクトリから外れていました。ディレクトリの次の更新（1時間以内）から、また載ります。",
  "st.returnedClose": "閉じる",
  "pr.nativesHintNew": "最初に保存してから{hours}時間は自由に変更できます。その後は{days}日に1回です。",
  "pr.nativesHintGrace":
    "{until}までは自由に変更できます。その後は{next}から変更でき、以降は{days}日に1回です。",
  "pr.nativesHintLocked": "次に変更できるのは{until}からです。母語は{days}日に1回変更できます。",
  "pr.nativesHintOpen": "母語は{days}日に1回変更できます。変更を保存すると、次の変更まで待つ期間が始まります。",
  "pr.nativesCooldownErr": "母語は{until}まで変更できないため、何も保存されませんでした。",
  "pr.nativesCooldownErrNoDate": "母語はまだ変更できないため、何も保存されませんでした。",
  "pr.nativesRestore": "元に戻して、ほかの変更を保存する",
  "ct.err.notApproved":
    "プロフィールの確認が済んで承認されると、申請を送れるようになります。状況はプロフィールのページで確認できます。",
  "ct.err.hidden":
    "モデレーターがアカウントを確認しているため、今は申請を送れません。詳しくはプロフィールのページをご覧ください。",
  "ct.err.paused":
    "モデレーターがアカウントを確認している間、申請の送信は止まっています。コンタクトへのメッセージは送れます。",
  "ct.err.dailyLimit": "今日のコンタクト申請の上限に達しました。UTCの午前0時を過ぎると、また送れます。",
  "ct.err.pendingLimit":
    "新しいアカウントでは、返事待ちの申請を一度に少ししか持てません。返事を待つか、「メッセージ → 申請」から取り消してください。",
  // TODO(native-review): ct.err.noCredits, da.removedCredits, lg.cr.5 (TASK-8).
  // TODO(native-review): da.removedPurchases, and the card hashes in lg.mod.body,
  // lg.del.removed and lg.del.kept (TASK-9).
  "ct.err.noCredits": "コンタクト申請の残りがありません。申請の承認や、コンタクトへのメッセージは、いつでも無料です。",
  "ct.err.alreadySent": "このメンバーにはすでに申請を送っているため、もう一度は送れません。",
  "ct.err.notSent": "この申請は送れません。",
  "ct.err.sendFailed": "申請を送れませんでした。接続を確認して、もう一度お試しください。",
  "ct.err.acceptNotApproved":
    "プロフィールが承認されると、リクエストの承認や別の日時の提案ができます。状況はプロフィールで確認できます。",
  "ct.err.acceptHidden":
    "モデレーターがアカウントを確認しています。辞退はできますが、今は承認や別の日時の提案はできません。",
  "ct.err.unavailable": "この申請はもう承認できません。",
  "ct.err.acceptFailed": "申請を承認できませんでした。接続を確認して、もう一度お試しください。",

  // TODO(native-review): cr.* (TASK-10)
  "cr.left": "申請の残り {n}件",
  "cr.leftOne": "申請の残り 1件",
  "cr.leftNone": "申請の残りはありません",
  "cr.updating": "更新中…",
  "cr.title": "コンタクト申請",
  "cr.blurb": "コンタクト申請を1件送るごとに1件使います。申請の承認や、コンタクトへのメッセージは、いつでも無料です。",
  "cr.buy": "コンタクト申請{requests}件を購入 — {usd}ドル",
  "cr.buyOnce": "Stripeでの1回きりの支払いで、自動更新はありません。",
  "cr.buyFree": "申請の承認やチャットは、いつでも無料です。",
  "cr.opening": "Stripeの決済ページを開いています…",
  "cr.err.signIn": "購入するには、もう一度サインインしてください。",
  "cr.err.off": "今はコンタクト申請が無料のため、購入するものはありません。",
  "cr.err.noProfile": "先にプロフィールを作成してください。その後、コンタクト申請を購入できます。",
  "cr.err.hold": "モデレーターがアカウントを確認している間は、コンタクト申請を購入できません。",
  "cr.err.notApproved":
    "プロフィールの確認が済んで承認されると、コンタクト申請を購入できるようになります。状況はプロフィールのページで確認できます。",
  "cr.err.failed":
    "Stripeの決済ページを開けませんでした。料金は発生していません。接続を確認して、もう一度お試しください。",
  "cr.err.offset": "お支払いの取り消しにより、現在は購入できません。再購入の前にサポートにお問い合わせください。",
  "cr.ret.waiting": "お支払いとコンタクト申請の残り件数を確認しています…",
  "cr.ret.refunded": "このお支払いは返金されました。このパックのコンタクト申請は残っていません。",
  "cr.ret.reversed": "このお支払いは取り消されました。このパックのコンタクト申請は残っていません。",
  "cr.ret.arrived": "お支払いを受け付けました。コンタクト申請{requests}件が追加されました。",
  "cr.ret.arrivedOne": "お支払いを受け付けました。コンタクト申請1件が追加されました。",
  "cr.ret.late":
    "お支払いと残り件数をまだ確認できません。再購入の前にもう一度確認してください。",
  "cr.ret.checkAgain": "もう一度確認する",
  "cr.ret.cancel": "購入を取り消しました。料金は発生していません。",
  "cr.ret.close": "閉じる",

  "mg.title": "会話",
  "mg.encShort": "端末間で暗号化",
  "mg.encrypted": "端末間で暗号化されています",
  "mg.requests": "連絡リクエスト",
  "mg.requestsTitle": "連絡リクエスト",
  "mg.composer": "メッセージを入力…",
  "mg.send": "送信",
  "mg.unread": "未読",
  "mg.emptyTitle": "まだ会話はありません",
  "mg.emptyBody": "相互マッチの相手に連絡リクエストを送ると、承認後にここで話せます。",
  "mg.viewDir": "ディレクトリを見る",
  "mg.select": "会話を選んでください。",
  "mg.newTitle": "リクエストが承認されました",
  "mg.newBody": "あいさつをして、初回に話したいテーマを提案しましょう。",
  "mg.keyChanged":
    "{name}さんの暗号鍵が新しくなりました。新しい端末からサインインした可能性があります。会話は引き続き暗号化されています。",
  // TODO(native-review)
  "mg.hiddenBody":
    "このメッセージは整合性チェックに失敗したため表示していません。⋯ メニューから通報することはできます。",
  // TODO(native-review)
  "mg.unreadableBody":
    "このメッセージは読み取れなかったため表示していません。気になる場合は、⋯ メニューからプロフィールを通報できます。",
  // TODO(native-review)
  "mg.hiddenPreview": "表示できないメッセージ",
  // TODO(native-review)
  "mg.tooLong": "1通のメッセージとしては長すぎます。2通に分けて送ってください。",
  "mg.blockedBody":
    "このメンバーをブロックしました。相手からの新しいメッセージは届かず、あなたのプロフィールも相手のディレクトリに表示されません。",
  "mg.unblock": "ブロックを解除",
  "mg.block": "ブロック",
  "mg.blockedComposer": "ブロック中は送信できません",
  "mg.sendFailed": "送信できませんでした：{error}",
  "mg.notContacts": "メッセージを送れるのは承認済みのコンタクトのみです。まずディレクトリから申請してください。",
  "mg.hidden":
    "モデレーターがアカウントを確認しているため、今はメッセージを送れません。詳しくはプロフィールのページをご覧ください。",
  "mg.peerNotReady":
    "この相手はまだ安全なメッセージングの設定を終えていません。一度サインインしてもらってから、もう一度お試しください。",
  "mg.signInPrompt": "メッセージの送受信にはサインインしてください。",
  "mg.needProfile.pre": "メッセージを始めるには、",
  "mg.needProfile.link": "プロフィールを作成",
  "mg.needProfile.post": "してください。",
  "mg.loading": "読み込み中…",

  // TODO(native-review): nudge.* and rp.*
  "nudge.body":
    "安全のためのお知らせ：詐欺では早い段階でお金、暗号資産、投資の話が出てくることがよくあります。ここで知り合った相手にお金やギフトカードを送らないでください。",
  "nudge.report": "このメッセージを通報",
  "nudge.dismiss": "閉じる",

  "rp.menuMessage": "メッセージを通報…",
  "rp.menuProfile": "プロフィールを通報",
  "rp.pickPrompt": "通報するメッセージを選んでください。",
  "rp.pickCancel": "キャンセル",
  "rp.titleMessage": "このメッセージを通報",
  "rp.titleProfile": "{name}さんを通報",
  "rp.revealMessage":
    "通報すると、運営者に見えるのはこの1通のメッセージの本文、{name}さんがいつあなたに送ったか、そしてあなたが選んだ理由とメモです。この会話のほかの内容は一切開示されません。",
  "rp.revealHidden":
    "このメッセージは受信時に整合性チェックに失敗したため表示していません。通報すると、運営者は受信したままの内容と、{name}さんがいつあなたに送ったかを受け取りますが、実際に何が書かれていたかは確認できません。この会話のほかの内容は一切開示されません。",
  "rp.revealProfile":
    "運営者に見えるのは{name}さんのプロフィールと、あなたが選んだ理由とメモです。メッセージは開示されません。",
  "rp.reasonLabel": "どのような問題ですか？",
  "rp.reason.scam": "詐欺、またはお金の要求",
  "rp.reason.off_platform_solicitation": "ほかのアプリやサイトへの移動をしつこく求める",
  "rp.reason.dating_harassment": "恋愛目的の誘い、または嫌がらせ",
  "rp.reason.spam": "スパムや宣伝",
  "rp.reason.other": "その他",
  "rp.noteLabel": "メモ（任意）",
  "rp.noteHint": "運営者の参考になることがあれば書いてください。{max}文字まで。",
  "rp.send": "通報する",
  "rp.sending": "送信中…",
  "rp.cancel": "キャンセル",
  "rp.sentTitle": "通報しました",
  "rp.sentBody": "ありがとうございます。通報はすべて人が確認します。ほかに必要な操作はありません。",
  "rp.close": "閉じる",
  "rp.limit": "今日はすでに{max}件通報しています。1日の上限に達したため、続きは明日送れます。",
  "rp.failed": "通報を送信できませんでした：{error}",

  "req.incoming": "受信 — {n}件",
  "req.accept": "承認する",
  "req.decline": "辞退",
  "req.declineNote": "辞退は相手に通知されません",
  "req.sent": "送信済み",
  "req.pending": "承認待ち",
  "req.cancel": "取り消す",
  "req.declinedH": "辞退されたリクエスト",
  "req.declinedTag": "辞退されました",

  "validation.handle_format":
    "ハンドルは3〜20文字（英小文字 a〜z、数字 0〜9、アンダースコア）で入力してください。",
  "validation.display_name_required": "プロフィールに表示する名前を入力してください。",
  "validation.display_name_too_long": "名前は50文字以内で入力してください。",
  "validation.bio_too_long": "自己紹介は1000文字以内で入力してください。",
  "validation.country_format": "国は2文字のコード（ISO 3166-1、例：JP）で入力してください。",
  "validation.timezone_invalid": "有効なタイムゾーンを入力してください（例：Asia/Tokyo）。",
  "validation.language_unknown": "認識できない言語です。",
  "validation.native_required": "母語を少なくとも1つ選んでください。",
  "validation.native_too_many": "母語は最大4つまで選べます。",
  "validation.learning_required": "学びたい言語を少なくとも1つ選んでください。",
  "validation.learning_too_many": "学びたい言語は最大6つまで選べます。",
  // TODO(native-review)
  "validation.text_has_link":
    "名前と自己紹介からリンクを削除してください。リンクはつながった後にメッセージで送れます。",
  // TODO(native-review)
  "validation.text_has_phone":
    "名前と自己紹介から電話番号を削除してください。つながった後にメッセージで伝えられます。",
  // TODO(native-review)
  "validation.text_has_contact":
    "名前と自己紹介からアプリのIDや「追加して」などを削除してください。アプリ名だけなら大丈夫です。IDはつながった後にメッセージで伝えてください。",
  "validation.generic": "入力が正しくありません。",

  // TODO(native-review): adm.* (the operator's /admin page, TASK-7)
  "adm.title": "管理",
  "stats.tab": "交流状況",
  "stats.days": "{n}日間",
  "stats.utc": "UTC・本日は集計時点まで",
  "stats.since": "集計開始は{date}（UTC）です。開始前の日は斜線で示し、合計から除いています。",
  "stats.active": "活動中の会員",
  "stats.listed": "掲載中で過去{n}日以内に利用",
  "stats.mutual": "相互に学べる相手あり",
  "stats.ofActive": "活動中の会員の{pct}",
  "stats.overlap": "練習時間が合う会員",
  "stats.withHours": "双方が時間を登録した会員は{n}人",
  "stats.conversations": "双方向のチャット",
  "stats.bothSent": "双方がメッセージを送信",
  "stats.priorCount": "前の期間 · {n}",
  "stats.chatNote": "最初の3項目は現在の掲載状況です。期間内に双方が送信したチャットを1件ずつ数えます。チャットや合意だけでは、実際に練習したかどうかは分かりません。",
  "stats.daily": "日別の件数",
  "stats.paid": "クレジット制",
  "stats.free": "リクエスト無料",
  "stats.noData": "データなし",
  "stats.compare": "増減は{dates}（UTC）の合計との比較です。本日分は集計途中です。",
  "stats.noPrior": "前の期間全体のデータがそろうと、増減を表示します。",
  "stats.introductions": "コンタクトリクエスト",
  "stats.exchanges": "練習の提案",
  "stats.credits": "リクエストクレジット",
  "stats.sent": "送信件数",
  "stats.accepted": "承認",
  "stats.declined": "辞退",
  "stats.expired": "期限切れ",
  "stats.withdrawn": "取り消し",
  "stats.proposed": "提案件数",
  "stats.countered": "別の日時の提案",
  "stats.agreed": "合意",
  "stats.purchases": "購入パック数",
  "stats.purchased": "購入クレジット数",
  "stats.spent": "使用クレジット数",
  "stats.reversed": "取り消したクレジット数",
  "stats.eventsNote": "行を選ぶと日別の件数を表示します。各操作は発生日に数えます。送信件数には提案、承認には合意を含みます。購入数に無償付与は含みません。取り消しには返金と支払いの異議申し立てを含みます。",
  "stats.pairs": "言語の組み合わせ",
  "stats.language": "言語で絞り込む",
  "stats.all": "すべての言語",
  "stats.gaps": "相手がいない会員を含む組のみ",
  "stats.pairsNote": "会員は複数の組に含まれることがあります。「相手あり」は互いに相手の母語を学んでいる場合、「時間登録」は双方が時間を登録している場合です。「時間一致」は今後7日間に双方の希望時間を確保できる場合です。",
  "stats.direction": "母語 → 学習中",
  "stats.members": "活動中",
  "stats.matched": "相手あり",
  "stats.scheduled": "時間登録",
  "stats.compatible": "時間一致",
  "stats.more": "さらに表示（残り{n}組）",
  "stats.noPairs": "この期間に活動中の言語の組み合わせはありません。",
  "stats.noGaps": "選択した範囲に相手がいない会員を含む組はありません。",
  "adm.notAdmin": "このページは利用できません。",
  "adm.signIn": "このページを使うには、運営者のアカウントでサインインしてください。",
  "adm.loading": "読み込み中…",
  "adm.mfaTitle": "2段階認証",
  "adm.mfaEnrollBody":
    "モデレーションには2段階認証が必要です。認証アプリでこのコードを読み取るか、キーを入力し、表示された6桁のコードを入力してください。",
  "adm.mfaKey": "キー",
  "adm.mfaVerifyBody": "認証アプリに表示されている6桁のコードを入力してください。",
  "adm.mfaCode": "コード",
  "adm.mfaSubmit": "確認する",
  "adm.mfaWrong": "コードが正しくありません。コードは30秒ごとに変わるので、最新のものを入力してください。",
  "adm.mfaFailed": "2段階認証を設定できませんでした。ページを再読み込みして、もう一度お試しください。",
  "adm.tabQueue": "確認待ち（{n}）",
  "adm.tabHistory": "履歴",
  "adm.refresh": "更新",
  "adm.queueEmpty": "確認が必要なものはありません。",
  "adm.loadFailed": "読み込めませんでした。接続を確認して「更新」を押してください。",
  "adm.deletedAccount": "削除されたアカウント",
  "adm.deletedKept.open_reports":
    "未解決の通報がある状態で{date}に削除されました。確認のためメールアドレスとカードのハッシュを最長1年間保管します。確認を終了しても既存の利用停止は解除されません。",
  "adm.deletedKept.moderation_hold":
    "非表示またはリクエスト停止中の{date}に削除されました。確認のためメールアドレスとカードのハッシュを最長1年間保管します。確認を終了しても既存の利用停止は解除されません。",
  "adm.release": "利用停止にせず終了",
  "adm.deletedNoHash":
    "削除済みです。メールアドレスのハッシュがないため、利用停止にすると通報は解決されますが、同じアドレスでの再登録は防げません。",
  "adm.bannedOn": "{date}に利用停止にしました。アカウントは削除済みで、通報と監査ログは残っています。",
  "adm.joined": "{date}に登録",
  "adm.lastActive": "{date}に利用",
  "adm.vis.public": "公開プロフィール",
  "adm.vis.members": "メンバー限定プロフィール",
  "adm.vis.hidden": "本人が非表示に設定",
  "adm.badgeReports": "未解決の通報：{n}件",
  "adm.badgeFlagged": "要確認：{reason}",
  "adm.badgeRejected": "不承認：{reason}",
  "adm.badgePending": "自動確認待ち",
  "adm.badgeHidden": "非表示",
  "adm.badgeAutoHidden": "自動で非表示",
  "adm.badgePaused": "リクエスト停止中",
  "adm.badgeAutoPaused": "リクエストを自動で停止",
  "adm.why.none": "理由なし",
  "adm.why.contact_info": "連絡先",
  "adm.why.dating": "出会い目的",
  "adm.why.commercial": "宣伝・販売",
  "adm.why.abusive": "攻撃的な表現",
  "adm.why.off_topic": "無関係・意味不明",
  "adm.why.screener_directed": "確認システムに向けた文章",
  "adm.why.unclear": "確認システムが判断できなかった",
  "adm.why.invalid_response": "確認システムの回答が使えなかった",
  "adm.why.triage_unavailable": "確認システムが利用できなかった",
  "adm.why.intake_missing": "モデレーターへのひとことが未記入",
  "adm.why.daily_limit": "1日の確認回数の上限",
  "adm.displayName": "表示名",
  "adm.bio": "自己紹介",
  "adm.intakeNote": "モデレーターへのひとこと",
  "adm.empty": "（なし）",
  "adm.reportLine": "{reason}・{kind}の通報・{reporter}から・{date}",
  "adm.kind.message": "メッセージ",
  "adm.kind.profile": "プロフィール",
  "adm.reporterNote": "通報者のメモ",
  "adm.proofVerified": "検証済み：通報されたメンバーがこの文章をそのまま送りました。",
  "adm.proofMismatch":
    "未検証です。通報されたメンバーが{time}に通報者へ何らかのメッセージを送ったことしか証明できません。下の文章は通報者の主張で、改ざんされている可能性があります。",
  "adm.proofNone":
    "未検証です。このメッセージについては何も証明できません。下の文章は通報者の主張で、改ざんされている可能性があります。",
  "adm.undecodable": "開示されたデータは文字として読めません。",
  "adm.dismiss": "却下",
  "adm.status.open": "未解決",
  "adm.status.dismissed": "却下済み",
  "adm.status.hidden": "解決：非表示",
  "adm.status.banned": "解決：利用停止",
  "adm.noteLabel": "監査ログ用のメモ（任意）",
  "adm.approve": "プロフィールを承認",
  "adm.rejectAs": "不承認にする理由…",
  "adm.hide": "プロフィールを非表示",
  "adm.keepHidden": "非表示のままにする",
  "adm.unhide": "非表示を解除",
  "adm.pause": "リクエストを停止",
  "adm.keepPaused": "停止したままにする",
  "adm.unpause": "リクエストの停止を解除",
  "adm.ban": "利用停止…",
  "adm.record": "すべての記録",
  "adm.err.not_admin": "このセッションは管理者として認められなくなりました。ページを再読み込みして、もう一度確認してください。",
  "adm.err.report_not_open": "この通報はすでに解決されています。「更新」で最新の状態を表示してください。",
  "adm.err.invalid_decision": "その判断はできません。",
  "adm.err.unknown_member": "このメンバーはもう存在しません。",
  "adm.err.profile_changed": "読み込んだ後にメンバーがプロフィールを変更しました。更新してもう一度読んでください。",
  "adm.err.cannot_ban_self": "自分のアカウントは利用停止にできません。",
  "adm.err.failed": "うまくいきませんでした。接続を確認して、もう一度お試しください。",
  "adm.banTitle": "{who}を利用停止にしますか？",
  "adm.banWhat": "次のことが行われます：",
  "adm.ban1": "アカウントと、そのプロフィール・鍵・保留中のリクエストを削除する",
  "adm.ban2": "同じメールアドレスでの再登録と、支払いに使ったカードでの購入を防ぐ",
  "adm.ban3": "このアカウントへの未解決の通報を「利用停止」として解決する",
  "adm.banKept": "通報と監査ログは残ります。",
  "adm.banReason": "理由（監査ログに残ります）",
  "adm.banConfirm": "利用停止にして削除",
  "adm.banning": "処理中…",
  "adm.cancel": "キャンセル",
  "adm.banDeleteFailed":
    "利用停止は記録され、メールアドレスもブロックされましたが、アカウントは削除されませんでした。もう一度利用停止にしてください。",
  "adm.banNoHash": "利用停止にしました。メールアドレスのハッシュがなかったため、このアドレスで再登録される可能性があります。",
  "adm.lookup": "メンバーを探す",
  "adm.lookupHint": "ハンドル、または削除されたアカウントのID",
  "adm.lookupGo": "開く",
  "adm.lookupNone": "そのハンドルのメンバーはいません。",
  "adm.recentTitle": "最近の対応",
  "adm.colWhen": "日時",
  "adm.colAction": "対応",
  "adm.colMember": "メンバー",
  "adm.colBy": "実行者",
  "adm.colNote": "メモ",
  "adm.auto": "自動",
  "adm.action.hide": "非表示にした",
  "adm.action.unhide": "非表示を解除した",
  "adm.action.pause": "リクエストを停止した",
  "adm.action.unpause": "リクエストの停止を解除した",
  "adm.action.ban": "利用停止にした",
  "adm.action.approve": "承認した",
  "adm.action.flag": "要確認にした",
  "adm.action.reject": "不承認にした",
  "adm.action.dismiss": "通報を却下した",
  "adm.action.release": "削除されたアカウントを利用停止にせず終了した",
  "adm.recordReports": "このアカウントへの通報（{n}件）",
  "adm.recordAudit": "監査ログ（{n}件）",
  "adm.none": "なし",
  "adm.back": "確認待ちに戻る",

  // TODO(native-review): ft.*, si.terms.*, pr.screenMore and lg.* (TASK-20).
  // This is a legal page: have it reviewed before launch, not only for style.
  "ft.privacy": "プライバシーと利用規約",
  "ft.source": "ソースコード",
  "si.terms.pre": "サインインすると、{age}歳以上であることを確認し、",
  "si.terms.link": "プライバシーと利用規約",
  "si.terms.post": "に同意したことになります。",
  "pr.screenMore": "チェックのしくみ",
  "lg.title": "プライバシーと利用規約",
  "lg.updated": "最終更新：{date}",
  "lg.intro":
    "このサイトがあなたの情報をどう扱うか、そして利用のルールを、わかりやすい言葉で説明します。限界があることは、限界があるとそのまま書いています。",
  "lg.tbd": "［公開前に確定します］",
  "lg.short.title": "要点",
  "lg.short.1":
    "メッセージはエンドツーエンドで暗号化されています。受け取った人が特定のメッセージを通報しない限り、私たちには読めません。",
  "lg.short.2":
    "公開プロフィールは公開です。誰でも見ることができ、コピーもできます。メンバーのみのプロフィールは、登録すれば誰でも見られます。非公開とは違います。",
  "lg.short.3":
    "プロフィールの文章とモデレーターへのひとことは、AnthropicのClaudeで、スパムや詐欺がないか自動でチェックされます。",
  "lg.short.4": "広告、アクセス解析、トラッキング用のCookieはありません。",
  "lg.short.5": "アカウントは、プロフィールページからいつでも自分で削除できます。",
  "lg.part.privacy": "プライバシー",
  "lg.part.terms": "利用規約",

  "lg.keep.title": "保存している情報",
  "lg.keep.intro": "サービスを運営するため、データベースには次の情報があります。",
  "lg.keep.1": "メールアドレス（サインイン、利用停止の実施、希望する場合のリクエスト通知に使います）",
  "lg.keep.2": "プロフィール：ハンドル、表示名、自己紹介、言語とレベルなど入力した項目と、その公開範囲",
  "lg.keep.3": "モデレーターへのひとこと、その自動チェックの結果、そして制限・通報・判断などのモデレーションの記録",
  "lg.keep.4":
    "最近の利用状況。一覧では「1週間以内に利用」などのおおまかな期間で表示します。利用しなくなった人のプロフィールは、30日でディレクトリから外れます",
  "lg.keep.5":
    "メッセージ用：公開鍵、コンタクトリクエスト、練習日時・言語ごとの時間・方法・頻度の提案、コンタクトとブロック、そして誰が誰にいつメッセージを送ったか（内容は含みません）",
  "lg.keep.6": "リクエストクレジットが有効になった場合は、購入とクレジットの残高",
  "lg.keep.7": "双方向のチャットを数えるため、各会話でどちらが送信したかを日ごとに記録します。60日後、またはコンタクトの記録が削除された時点で消去します。交流状況のレポートには集計結果のみを表示します",
  "lg.keep.outro":
    "これらを売ることはありません。共有するのは、サイトの一部を運営する下記のサービスと、法律で求められた場合だけです。",

  "lg.vis.title": "プロフィールを見られる人",
  "lg.vis.public":
    "公開：サインインしていない人を含め、インターネット上の誰でも見られます。ディレクトリは誰でもダウンロードできるファイルとして公開されるため、公開プロフィールは他人にコピー・保存・インデックスされることがあります。公開されて困ることは書かないでください。",
  "lg.vis.members":
    "メンバーのみ：サインインしている人なら誰でも見られます。これは秘密を守るためではなく、見る人の責任をはっきりさせるためのものです。誰でも登録でき、どのメンバーもメンバー用のディレクトリをダウンロードできます。違いは、見る人全員が、利用停止にできるアカウントを持っていることです。練習時間と希望は、公開プロフィールでもメンバー用の一覧にのみ掲載されます。",
  "lg.vis.hidden": "非表示：ディレクトリに載りません。すでにやりとりしている相手は、引き続きメッセージを送れます。",
  "lg.vis.delay":
    "変更が全員に届くまでには時間がかかります。ディレクトリはおよそ30分ごとに作り直され、ブラウザがさらに最大30分ほど前のコピーを使うことがあるため、公開範囲の変更・編集・削除がすべての場所に反映されるまで約1時間かかります。ほかの人がすでに保存したコピーは変わりません。",

  "lg.msg.title": "メッセージ",
  "lg.msg.e2ee":
    "メッセージは、Signalプロトコルのオープンソースライブラリであるlibsignalでエンドツーエンド暗号化されるため、読めるのはあなたと相手だけです。サーバーは暗号化されたメッセージを相手の端末が受け取るまでだけ保管し、受け取られたら削除します。",
  "lg.msg.meta":
    "サーバーに見えるもの：誰が誰に、いつ、どのくらいの長さのメッセージを送ったか。受け取った人がそのメッセージを通報しない限り、内容が見えることはありません。",
  "lg.msg.device":
    "鍵とメッセージ履歴は、このブラウザ（この1台の端末）に保存されます。このサイトのデータを消したり、別のブラウザや端末に移ったりすると、新しい鍵になります。以前のメッセージはそこでは読めず、相手にはあなたの鍵が変わったことが表示されます。私たちはメッセージを持っていないので、失われたメッセージを復元することはできません。",

  "lg.rep.title": "通報",
  "lg.rep.what":
    "プロフィールや、受け取ったメッセージを通報できます。メッセージを通報すると、そのメッセージ1件の本文と、送信者がその時刻に本当に送ったことを確かめられる暗号学的な証明が送られます。会話のほかの部分は送られません。あなたのほかのメッセージも、相手のメッセージもです。",
  "lg.rep.who":
    "モデレーターには通報した人がわかります。通報された人に、誰が通報したかが伝わることはなく、その人に表示される内容が通報に触れることもありません。",
  "lg.rep.keep": "判断ができるよう、通報とモデレーションの記録は、アカウントが削除された後も保管されます。",

  "lg.scr.title": "自動チェック",
  "lg.scr.what":
    "プロフィールがディレクトリに載る前と、文章が変わるたびに、表示名・自己紹介・モデレーターへのひとことに、スパム・詐欺・出会い目的の内容がないかをチェックします。まず簡単なルールで確認し、次にAnthropicのAPIを通じて、Anthropic製のAIモデルClaude Haiku 5.5に文章を送ります。",
  "lg.scr.sent":
    "送るのはこの3つの文章だけです。アカウントID、ハンドル、メールアドレス、メッセージは送りません。メッセージがチェックされることはありません。",
  "lg.scr.anthropic":
    "Anthropicは、送られた内容をモデルの学習に使わず、30日以内に削除します。ただし、利用ポリシーの執行のために長く保管する必要がある場合や、法律で求められた場合は除きます。",
  "lg.scr.terms": "Anthropicの商用利用規約",
  "lg.scr.retention": "AnthropicがAPIのデータを保管する期間",
  "lg.scr.result":
    "私たちが保管するのは、結果（承認、モデレーターの確認待ち、または理由つきの不承認）、チェックした文章のフィンガープリント（ハッシュ）、そしてチェックの回数を制限するためのチェック記録（時刻・モデル・結果）です。いずれもアカウントと一緒に削除されます。",
  "lg.scr.human":
    "プロフィールが承認されなかった場合は、その理由と直し方がプロフィールページに表示されます。チェックで判断がつかなかったプロフィールは、同じ文章を読むモデレーターの確認を待ちます。",

  "lg.auth.title": "サインイン",
  "lg.auth.email":
    "サインインは、メールで届くリンクから行います。パスワードがないので、漏れることもありません。サインイン用のメールはResendが送信します。",
  "lg.auth.turnstile":
    "サインインページでは、リンクを求めているのがボットではなく実際のブラウザかどうかを確かめるため、Cloudflare Turnstileを使っています。TurnstileはIPアドレスやブラウザなどの情報を見ます。Cloudflareは、これをボットの検出に使い、個人の特定や広告のターゲティングには使わないとしています。",
  "lg.auth.refuse": "使い捨てメールアドレス、利用停止中のアドレス、削除後に確認中のアドレスでは登録できません。別名のアドレスにも同じ制限を適用するため、アカウントの利用中はメールアドレスの鍵付きハッシュを保管します。",

  "lg.blk.title": "ブロック",
  "lg.blk.body":
    "ブロックすると、その人はあなたに連絡できなくなります。サーバーがリクエストとメッセージを拒否します。ただし、プロフィールが公開またはメンバーのみの場合、その人がプロフィールを見ることは止められません。サインアウトしたり別のアカウントを使ったりすれば、どのみち見られるからです。自分のディレクトリ表示からその人を外すのは、あなたの端末上の便宜であって、保護ではありません。",

  "lg.local.title": "ブラウザに保存されるもの",
  "lg.local.body":
    "サインインの状態、表示言語、暗号鍵とメッセージ履歴、そしてディレクトリのコピーです。広告やアクセス解析のCookie、トラッキングピクセルはありません。アカウント削除時に、このブラウザのメッセージデータとディレクトリのコピーも削除します。処理が完了しなかった場合は、ブラウザの設定でこのサイトのデータを消去してください。",

  "lg.del.title": "アカウントの削除",
  "lg.del.how": "「プロフィール」ページで「アカウントを削除」を選び、確認します。すぐに削除され、元に戻すことはできません。",
  "lg.del.removed":
    "削除されるのは、プロフィール（約1時間以内にディレクトリから外れます）、モデレーターへのひとこととそのチェック結果、サーバー上の暗号鍵、コンタクトリクエスト、練習日時・言語ごとの時間・方法・頻度の提案、コンタクトとブロック、リクエストクレジットとその履歴、クレジット購入の記録、サーバー上で配信を待っているメッセージです。このブラウザのメッセージ履歴と鍵も削除を試みます。ほかに使ったブラウザのデータは、消すまで残ります。",
  "lg.del.kept":
    "アカウント識別子を含まない活動の集計結果は残ります。すでに届いたメッセージ（相手の端末に残ります）と、このアカウントに関する通報・モデレーションの記録は削除されません。ハンドルのソルト付きハッシュを6か月間保管し、すぐにほかの人が使えないようにします。アカウントに未対応の通報やモデレーションによる制限があった場合は、利用停止を適用できるよう、メールアドレスと支払いに使ったカードのソルト付きハッシュを1年を上限に判断が下されるまで保管します。保留期間中は同じアドレスで再登録できません。購入済みのパックの重複処理を防ぐため、アカウントと紐付けずに決済セッションIDの鍵付きハッシュを保管します。",

  "lg.svc.title": "サイトの一部を運営するサービス",
  "lg.svc.supabase": "Supabaseが、データベース・サインイン・サーバー機能をホストしています。",
  "lg.svc.anthropic": "Anthropicが、上に書いたとおりプロフィールの文章をチェックします。",
  "lg.svc.cloudflare": "Cloudflareが、サインインページでTurnstileを動かしています。",
  "lg.svc.resend": "Resendがサインイン用のメールと、希望する場合にリクエスト通知を送信します。通知にプロフィールやメッセージの内容は含みません。",
  "lg.svc.stripe":
    "Stripeが支払いを処理します（リクエストクレジットが有効な場合のみ）。カード情報はStripeに送られ、私たちには届きません。",
  "lg.svc.host":
    "サイトのファイルはウェブホストから配信されます。ほかのウェブサイトと同じく、ページを読み込むとIPアドレスがホストに伝わります。",
  "lg.svc.policy": "プライバシーポリシー",
  "lg.svc.abroad": "これらのサービスは、あなたの国の外でデータを扱うことがあります。",

  "lg.rights.title": "あなたにできること",
  "lg.rights.body":
    "プロフィールはいつでも確認・変更でき、非表示にすることも、アカウントを自分で削除することもできます。保有している情報のコピーや訂正など、それ以外のご依頼は、このページの最後にある連絡先までお送りください。",

  "lg.age.title": "利用できる人",
  "lg.age.body":
    "{age}歳以上の方が利用できます。アカウントは1つだけにし、話せる言語や学んでいる言語も含めて、自分のことを正直に書いてください。",

  "lg.use.title": "利用の目的",
  "lg.use.intro": "これは言語交換のパートナーを見つけるためのディレクトリです。次の目的には使わないでください。",
  "lg.use.1": "出会い・恋愛",
  "lg.use.2": "販売・広告・勧誘",
  "lg.use.3": "お金・贈り物・暗号資産・投資を求めること",
  "lg.use.4": "嫌がらせ・ヘイト・性的な内容",
  "lg.use.5": "メンバーのプロフィールを集めて、ほかの場所で連絡したり公開したりすること",
  "lg.use.6": "別のアカウントを使うなどして、ブロック・制限・利用停止を回避すること",

  "lg.mod.title": "モデレーション",
  "lg.mod.body":
    "詐欺を防ぐため、いくつかの制限が自動でかかります。新しいプロフィールはチェックを待ち、コンタクトリクエストには1日の上限があり、ブロックや通報が重なったアカウントは、モデレーターが確認するまでリクエストが停止されたり、プロフィールが非表示になったりすることがあります。モデレーターも、プロフィールの非表示、リクエストの停止、アカウントの利用停止を行えます。利用停止になるとアカウントは削除され、再登録やクレジットの購入ができないよう、メールアドレスと支払いに使われたカードのソルト付きハッシュが保管されます。",

  "lg.cr.title": "リクエストクレジット",
  "lg.cr.now":
    "コンタクトリクエストが無料のときは、クレジットは必要ありません。クレジットが必要な場合は、次の条件が適用されます。",
  "lg.cr.1":
    "クレジットはパックで販売します。コンタクトリクエスト{requests}件分で{usd}米ドルの、Stripeを通じた1回きりの購入で、定期購入ではありません。",
  "lg.cr.2":
    "コンタクトリクエストを1件送るごとに、クレジットを1つ使います。リクエストが断られたり、返事がなかったりしても、クレジットは返金されません。",
  "lg.cr.3":
    "支払いが返金された場合や、異議申し立て（チャージバック）があった場合は、その支払いで得たクレジットは取り消されます。異議申し立てがあった場合は、モデレーターが確認するまで、そのアカウントのリクエストも停止されます。",
  "lg.cr.4":
    "利用停止になった人がクレジットを買えないよう、カード番号ではなく、カードのフィンガープリントのソルト付きハッシュを保管します。",
  "lg.cr.5": "未使用のクレジットは、アカウントを削除すると一緒に削除され、返金されません。",

  "lg.source.title": "ウェブアプリのソースコード",
  "lg.source.license": "ウェブアプリは GNU Affero General Public License バージョン3のみ（AGPL-3.0-only）に基づいて公開しています。",
  "lg.source.link": "GitHubでソースコードを見る",

  "lg.misc.title": "その他",
  "lg.misc.asis":
    "このサービスは小規模な運営者が運営しており、現状のまま提供されます。常に利用できることや、誤りがないことは保証しません。サービスを変更したり、終了したりすることがあります。",
  "lg.misc.changes": "このページを変更したときは、冒頭の日付も更新します。",
  "lg.misc.law": "この規約は{law}に準拠します。",

  "lg.who.title": "運営者",
  "lg.who.body": "このサービスは{name}が運営しています。",
  "lg.who.contact.pre": "プライバシーに関するご質問、ご自身のデータについてのご依頼、不正利用の報告は、",
  "lg.who.contact.post": "までお送りください。",
} as const satisfies Record<MessageKey, string>;

export type Locale = "ja" | "en";
/** Both dictionaries. Exported for tests that check copy (accountState.test.ts). */
export const MESSAGES: Record<Locale, Record<MessageKey, string>> = { en, ja };

export type MessageParams = Record<string, string | number>;

function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name) =>
    name in params ? String(params[name]) : whole,
  );
}

const STORAGE_KEY = "ui-locale";

function detectLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "ja" || saved === "en") return saved;
  } catch {
    /* storage unavailable (private mode etc.) — fall through to detection */
  }
  return navigator.language?.toLowerCase().startsWith("ja") ? "ja" : "en";
}

interface I18n {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: MessageKey, params?: MessageParams) => string;
}

const I18nContext = createContext<I18n>({
  locale: "en",
  setLocale: () => {},
  t: (k, params) => interpolate(en[k], params),
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    try {
      window.localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* non-fatal */
    }
  };

  const t = (key: MessageKey, params?: MessageParams) =>
    interpolate(MESSAGES[locale][key], params);

  return <I18nContext.Provider value={{ locale, setLocale, t }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
