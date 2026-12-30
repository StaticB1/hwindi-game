// The people you carry. Each kind wants a different drive from you, and they do not agree with each other.
import { PERSONAS } from './haggle.js';

// pace: how they feel about speed and near misses (-1 hates it, 1 loves it). care: how much bumps and crashes hurt. hurry: how tight their time is.
export const KIND = {
  elder: { pace: -1, care: 1.3, hurry: 0.8 },
  student: { pace: 1, care: 0.6, hurry: 1 },
  worker: { pace: 0.3, care: 0.9, hurry: 1.35 },
  shopper: { pace: -0.4, care: 1.2, hurry: 0.9, slow: true },
};
export const PERSONA_KIND = { gogo: 'elder', student: 'student', vendor: 'shopper', clerk: 'worker', preacher: 'elder', nurse: 'worker' };

// What riders say on the road. say(kind of moment) picks a line; every line here also exists as a recording (audio/voice/ride/).
export const LINES = {
  gogo: {
    fast: ['Slow down, my grandson! I am old, not in a hurry!', 'Is there a fire? Then why are we flying?'],
    crash: ['Hayi! You will kill us all!', 'My hip! My vegetables! My hip!'],
    pothole: ['Oh! That one went right up my back.', 'You found every hole in this road, my grandson.'],
    close: ['I closed my eyes. Tell me when it is over.'],
    late: ['The cabbages will be finished before we get there.'],
    happy: ['Ngiyabonga, my grandson. You drive like a good boy.', 'Now that is how you carry a grandmother.'],
    sad: ['Next time I will walk. My feet are safer.'],
    goats: ['Leave them, my grandson. The goats were here first.'],
  },
  student: {
    fast: ['Yes, mukoma! Now we are moving!', 'Turn it up! Turn everything up!'],
    crash: ['Mukoma! I almost swallowed my phone!', 'Okay, that one was not cool.'],
    pothole: ['Ha! Free roller coaster!'],
    close: ['Did you see that? Did everybody see that?', 'So close! Do it again!'],
    late: ['My lecture started, mukoma. It started yesterday, the way you drive.'],
    happy: ['Best kombi in town. I am telling everyone.', 'Sharp, mukoma! Same time tomorrow.'],
    sad: ['I could have walked faster. Backwards.'],
    goats: ['Wait, wait, let me take a picture!'],
  },
  vendor: {
    fast: ['My tomatoes! Drive like there are tomatoes!'],
    crash: ['Aiwa! Who is paying for these tomatoes?', 'That is soup now. You have made soup.'],
    pothole: ['Careful! That bag is my school fees!'],
    close: ['Ah! You want to finish me before the market does?'],
    late: ['Customers do not wait, driver. Neither do I.'],
    happy: ['Not one tomato lost. You, I will look for tomorrow.'],
    sad: ['I carry these bags better on my head.'],
    goats: ['If one goat touches my bag, I am selling that goat.'],
  },
  clerk: {
    fast: ['Yes, good. This is the correct speed, my friend.'],
    crash: ['My friend, I work with insurance. This is very bad.'],
    pothole: ['There goes my coffee. And my shirt.'],
    close: ['I would like to arrive in one piece, my friend.'],
    late: ['It is eight fifty-two, my friend. Eight fifty-two!', 'My manager is standing at the door. I can feel it.'],
    happy: ['On time. I will write this down, nobody will believe it.'],
    sad: ['I am going to be late, and I am going to say your name.'],
    goats: ['I cannot tell my manager it was goats. Not again.'],
  },
  preacher: {
    fast: ['My son, heaven is not leaving without us. Slow down.'],
    crash: ['Lord, have mercy! And you, hold the wheel!'],
    pothole: ['Even that hole, my son, was put there to teach us.'],
    close: ['I have never prayed so quickly in my life.'],
    late: ['Patience is a virtue, my son. But they have started singing.'],
    happy: ['Bless your hands, bless your tyres. Go well, my son.'],
    sad: ['I will pray for your driving. It will be a long prayer.'],
    goats: ['Let the flock pass, my son.'],
  },
  nurse: {
    fast: ['Go on, then. If you crash, I know people.'],
    crash: ['I am off duty. Nobody is allowed to bleed.'],
    pothole: ['I was asleep. I was finally asleep.'],
    close: ['I have seen how that ends. At work. Do not.'],
    late: ['My bed is waiting. Do not come between us.'],
    happy: ['Smoothest ride all week. I nearly slept. Thank you.'],
    sad: ['Twelve hours on my feet, and that was the worst part.'],
    goats: ['Of course. Goats. Why not goats.'],
  },
  // everybody else, in four shared voices
  ma: {
    fast: ['Driver! There are people in this kombi!'], crash: ['Hey! Watch the road!'], pothole: ['Ow! My back!'], close: ['Whoa! That was too close!'],
    late: ['Driver, are we going today or tomorrow?'], happy: ['Thank you, driver. Go well.'], sad: ['Never again. Never.'], goats: ['Hoot at them, driver!'],
  },
  fa: {
    fast: ['Please, driver, slowly!'], crash: ['Jesus! What was that?'], pothole: ['Eish, that hole!'], close: ['My heart! Driver, my heart!'],
    late: ['I am late, driver. Let us go, let us go.'], happy: ['That was a nice ride. Thank you!'], sad: ['I want my money back.'], goats: ['Oh look, goats!'],
  },
  mb: {
    fast: ['Yes, driver! Show them!'], crash: ['Ah, no, driver, what are you doing?'], pothole: ['Wow. Okay. That was a big one.'], close: ['Ooh, you missed him by a finger!'],
    late: ['Eish, we are late.'], happy: ['Sharp, driver! Good one.'], sad: ['That was terrible, my friend.'], goats: ['Goats! In rush hour!'],
  },
  fb: {
    fast: ['Faster, driver, I love it!'], crash: ['Hey, hey, hey! Careful!'], pothole: ['Ouch! I bit my tongue!'], close: ['Yoh! Did you see his face?'],
    late: ['Driver, my time is going.'], happy: ['Lovely. See you tomorrow!'], sad: ['I should have taken the other kombi.'], goats: ['They walk like they own the road.'],
  },
};
// What a regular asks of you once the fare is settled. gentle: no bumps, no crashes. quick: there before the clock runs out. air: jump the railway. wild: a good style run.
export const ASKS = {
  gogo: { gentle: 'No bumps today, my grandson. I am carrying eggs.' },
  vendor: { gentle: 'Tomatoes on my lap, driver. Not one bump, you hear me?' },
  nurse: { gentle: 'I am going to sleep now. Wake me with a bump and we will have a problem.' },
  clerk: { quick: 'Get me there before my manager, my friend, and there is something extra for you.' },
  preacher: { quick: 'The choir is starting without me, my son. A little speed. Just a little.' },
  student: { air: 'Mukoma, the railway line! Hit it fast and let us fly!', wild: 'Show them some real driving, mukoma. Something I can post.' },
};
export const askClip = (who, kind) => `ride/${who}-ask-${kind}`;
// Your own voice at the stops, and the rivals'.
export const SHOUTS = {
  hwindi: ['Town! Town! One dollar, let us go!', 'Two more! Two more and we fly!', 'Come, come, come! Plenty of space inside!', 'Market, Clinic, Mall! Who is going?', 'Move to the back! There is always space at the back!'],
  fast: ['Too slow, old man! They are mine!', 'Thank you for warming them up for me!', 'Eat my dust!'],
  slow: ['No rush, no rush. I will take these ones.', 'Slowly, slowly, and I still got them.'],
};
// The owner of the kombi, on the phone: before a shift, and after it.
export const OWNER = {
  mon: 'My friend, that kombi is my child. Bring it back in one piece, and bring me my money.',
  tue: 'Market day! Everybody has a bag and everybody has money. Do not come back with excuses.',
  wed: 'It is raining. The road is a river and those tyres are as old as you are. Slowly, please.',
  thu: 'There are police on the avenue. Smile, drive slowly, and do not mention my name.',
  fri: 'Month end! Today the whole town has been paid. Today, we also get paid.',
  sat: 'Today is the derby, and Fast Lane is telling people that he owns this town. Finish him.',
  met: ['Ah, beautiful. You see? We are a family.', 'All of it? Every dollar? I am almost proud of you.'],
  missed: ['This is not the number we discussed.', 'My wife is asking where the money is. What must I tell my wife?'],
  fired: 'Give me the keys. My nephew cannot drive either, but at least he is my nephew.',
  king: 'They are singing your name at the Rank. Keep the keys, champion. The kombi is yours.',
  week: 'Well, the week is finished, and so are my nerves. Come back Monday. We try again.',
};
export const ownerClip = (key, i = 0) => `ride/owner-${key}${Array.isArray(OWNER[key]) ? `-${i}` : ''}`;
const GENERIC = ['ma', 'fa', 'mb', 'fb'];

export function makeRider(g, from, to, dist, persona = null) {
  const kinds = ['worker', 'worker', 'student', 'student', 'elder', 'shopper', 'shopper'];
  const kind = persona ? PERSONA_KIND[persona] : kinds[Math.floor(g.rand() * kinds.length)];
  const fare = dist < 260 ? 0.5 : dist < 480 ? 1 : 1.5;
  let voice = persona;
  if (!voice) voice = kind === 'elder' ? (g.rand() < 0.5 ? 'ma' : 'fa') : kind === 'student' ? (g.rand() < 0.5 ? 'mb' : 'fb') : GENERIC[Math.floor(g.rand() * 4)];
  return {
    id: ++g.pid, persona, name: persona ? PERSONAS.find((p) => p.id === persona).name : null, kind, voice, look: (g.pid * 7919 + g.seed * 104729) % 1000003,
    from: from.id, to: to.id, fare, dist, bags: kind === 'shopper' ? 2 : 0,
    state: 'waiting', // waiting, coming (walking to the door), riding, gone
    x: 0, z: 0, heading: 0, slot: 0, seat: -1, patience: persona ? 95 : 42 + g.rand() * 34, mood: 0.75, since: g.t, boardedAt: null,
    par: 24 + dist / (7.2 * KIND[kind].hurry) , facts: [], quiet: 0,
  };
}
export function lineFor(voice, moment, rand) {
  const set = LINES[voice] && LINES[voice][moment];
  if (!set) return null;
  const i = Math.floor(rand() * set.length);
  return { text: set[i], clip: `ride/${voice}-${moment}-${i}` };
}
