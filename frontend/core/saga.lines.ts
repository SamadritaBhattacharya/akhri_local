// Every line of Story Mode in English. The Hinglish that people see and hear is in saga.hinglish.json. No Sarvam call during a ride. The rules are in saga.ts.
export type Speaker = "aunty" | "tc" | "conductor" | "chai" | "voice" | "you" | "bunty" | "text"; // text: a caption nobody says
export type Flag = "cat" | "ran" | "boxSafe" | "respect" | "truth" | "hid" | "woke" | "alone" | "door" | "crossed";
export type Say = { who: Speaker; text: string; if?: Flag; unless?: Flag };
export type Side = { label: string; why: string; doing: [string, string, string]; by: Speaker; after: Say[] };
export type Chapter = { title: string; place: string; scene: Say[]; ask: string; left: Side; right: Side; skipped: Say[]; hook: Say[] };
export type EndingId = "passenger" | "secret" | "home" | "alone";
export type Ending = { title: string; clock: string; lines: Say[]; share: string };
/** Before chapter 1: who is on the train and what the player does. `pic` is a picture in public/story/intro. */
export type Page = Say & { pic: string; title: string };
export type SagaLines = { intro: Page[]; chapters: Chapter[]; crush: string[]; rest: string[]; brake: string[]; endings: Record<EndingId, Ending>; message: { half: string; whole: string } };

export const SAGA: SagaLines = {
  intro: [
    { pic: "train", title: "The last local", who: "text", text: "This is Mumbai's last local. They say whoever fell asleep on it never got off." },
    { pic: "box", title: "Your job", who: "text", text: "You must carry twelve ladoos to Borivali. A birthday is waiting there." },
    { pic: "aunty", title: "Aunty", who: "aunty", text: "I am Aunty. One half squat, and I will tell the whole coach." },
    { pic: "conductor", title: "Conductor", who: "conductor", text: "I am the conductor! No space, no time, no brakes. Welcome!" },
    { pic: "tc", title: "Ticket checker", who: "tc", text: "Ticket checker. You may lie to me. I will remember it." },
    { pic: "cat", title: "The cat", who: "text", text: "And one cat. She trusts nobody. After meeting you, even less." },
    { pic: "coach", title: "What you do", who: "text", text: "At every turn, raise a hand to choose. Then exercise. Your effort moves the story." },
    { pic: "loss", title: "What you can lose", who: "text", text: "Three wrong reps, and one ladoo is crushed. Five chapters, four endings. Yours is up to you." },
    { pic: "aunty2", title: "Ready?", who: "aunty", text: "Come on, stand up, beta. The sofa will not miss you. Camera on, and let's go!" },
  ],
  chapters: [
    {
      title: "Don't Stop",
      place: "Churchgate, 00:58",
      scene: [
        { who: "aunty", text: "Twelve ladoos, beta. My Bunty turns eight tonight. Take them to Borivali." },
        { who: "text", text: "Somewhere close, a hidden phone crackles." },
        { who: "voice", text: "Don't stop moving. Everyone who stopped is still on this train..." },
        { who: "aunty", text: "That voice? Nothing, beta. Just promise me one thing. You will reach." },
        { who: "conductor", text: "Last local! Leaving now! Now means now!" },
        { who: "text", text: "A cat is caught under a luggage cart. More annoyed than hurt." },
      ],
      ask: "The train is leaving. What do you do?",
      left: {
        label: "Save the cat",
        why: "Each squat lifts the cart a little higher.",
        doing: ["Lift, beta! The cat is watching!", "Higher! One whisker is free!", "Last push! Here comes the cat!"],
        by: "aunty",
        after: [
          { who: "text", text: "The cat hops in and sits beside you like family." },
          { who: "conductor", text: "Cat has no ticket! Fine, cat can stay!" },
        ],
      },
      right: {
        label: "Run for it",
        why: "Every step brings you closer to the door.",
        doing: ["Run, run! The door is moving!", "Faster legs! My hand is right here!", "Almost in! Grab the handle!"],
        by: "conductor",
        after: [
          { who: "text", text: "You make it. The cat wiggles free and makes it too." },
          { who: "text", text: "It stares at you. It will remember this." },
        ],
      },
      skipped: [{ who: "conductor", text: "I lifted the cart! Cat is fine! Get in, get in!" }],
      hook: [
        { who: "text", text: "Ten minutes later, every clock still says 00:58." },
        { who: "aunty", text: "Don't stare at the clock, beta. It doesn't like that." },
      ],
    },
    {
      title: "This Seat Is Taken",
      place: "Dadar, 00:58",
      scene: [
        { who: "conductor", text: "Move inside! There is no inside! Move anyway!" },
        { who: "aunty", text: "This seat is taken. Yes, I can see it is empty." },
        { who: "aunty", text: "It is for Bunty. I kept it so long, I forgot which night it is." },
        { who: "aunty", text: "Crying? Me? No, no. Something went into my eye." },
        { who: "text", text: "The crowd pushes in. The ladoo box starts to bend." },
      ],
      ask: "How do you save the box?",
      left: {
        label: "Push through",
        why: "Punch the air, and the crowd makes room.",
        doing: ["Make space! Hands coming through!", "Good! I can see the floor!", "One more gap! Box first!"],
        by: "conductor",
        after: [
          { who: "aunty", text: "Fine. The box gets one corner. Only the box." },
          { who: "text", text: "The box is wedged in tight. No brake can move it." },
        ],
      },
      right: {
        label: "Sit on air",
        why: "You respect the seat and shield the box.",
        doing: ["Sitting on air? Very stylish, beta.", "Don't peek at the seat. Stay low.", "Nearly done. Even I am impressed."],
        by: "aunty",
        after: [
          { who: "text", text: "The crowd squashed one ladoo. It was very brave." },
          { who: "aunty", text: "You never asked for the seat. I will remember that." },
        ],
      },
      skipped: [{ who: "aunty", text: "Rest, beta. I will hold the box on my lap." }],
      hook: [
        { who: "text", text: "A sleeping man tastes one crumb, sits up and asks what year it is." },
        { who: "text", text: "You tell him. The whole coach goes silent." },
      ],
    },
    {
      title: "One Honest Rider",
      place: "Bandra, 00:58",
      scene: [
        { who: "text", text: "The cat sits behind the ladoo box like a guard.", if: "cat" },
        { who: "text", text: "The angry cat swipes at the box. One ladoo rolls away.", if: "ran" },
        { who: "text", text: "The ticket checker walks in. The box starts ringing." },
        { who: "tc", text: "Ladoos do not ring." },
        { who: "tc", text: "Open the box, or tell me a very good story." },
      ],
      ask: "What do you tell the checker?",
      left: {
        label: "Tell the truth",
        why: "Hold a namaste while he reads your face.",
        doing: ["Hands together. Look at me.", "Hmm. You are not even blinking.", "Strange. I believe you."],
        by: "tc",
        after: [
          { who: "you", text: "There is a phone inside. I don't know whose. That is the truth." },
          { who: "tc", text: "One honest rider in 28 years. I keep one ladoo as evidence." },
        ],
      },
      right: {
        label: "Hide the phone",
        why: "Each reach slides it along the luggage rack.",
        doing: ["Slowly, beta. He is looking left.", "Reach higher. I will cough loudly.", "Almost there. He only suspects everything."],
        by: "chai",
        after: [
          { who: "text", text: "The phone slides into the dark and goes quiet." },
          { who: "tc", text: "I heard nothing. I will remember that I heard nothing." },
        ],
      },
      skipped: [{ who: "tc", text: "Sit. Catch your breath. I can be suspicious later." }],
      hook: [
        { who: "tc", text: "Many riders carried that box before you. They are sitting behind you." },
        { who: "text", text: "You turn around. Every light goes out." },
      ],
    },
    {
      title: "Legs Only",
      place: "Andheri, 00:58",
      scene: [
        { who: "conductor", text: "Shh. The motor is dead. Now this train runs on legs." },
        { who: "conductor", text: "It has been 00:58 since 1998. Nobody got past this tunnel." },
        { who: "aunty", text: "Bunty was eight that night, beta. I gave up right here." },
        { who: "aunty", text: "I only sat down for one minute. Just one minute." },
        { who: "voice", text: "They are not gone. They only forgot where they were going." },
        { who: "conductor", text: "We are slowing down. If we stop here, we stay here." },
      ],
      ask: "How do you move the train?",
      left: {
        label: "Wake everyone",
        why: "Hold both handles and light spreads through the coach.",
        doing: ["Hold on. One light is waking.", "Look behind you. More lights.", "Don't let go. They can hear you."],
        by: "voice",
        after: [
          { who: "text", text: "The cat's eyes lead the light to the very last seat.", if: "cat" },
          { who: "chai", text: "I remember now. I was going home to Malad." },
          { who: "text", text: "Every foot moves together. The train runs." },
        ],
      },
      right: {
        label: "Run it alone",
        why: "Your steps are the only engine left.",
        doing: ["Softly. Left, right. It is moving.", "I see grey light ahead.", "Keep going. Nobody got this far."],
        by: "conductor",
        after: [
          { who: "text", text: "The angry cat runs ahead. Even it wants to get home.", if: "ran" },
          { who: "text", text: "The train rolls out. Behind you, everyone is still asleep." },
        ],
      },
      skipped: [{ who: "aunty", text: "Breathe, beta. The slope will carry us a little." }],
      hook: [
        { who: "text", text: "Dawn. Borivali. One grown man waits on the platform in a party hat." },
        { who: "bunty", text: "Is this the 00:58? I have waited since I was eight." },
      ],
    },
    {
      title: "00:59",
      place: "Borivali, 00:58",
      scene: [
        { who: "text", text: "The doors open. Then they start to close." },
        { who: "tc", text: "Your evidence, returned. I never bit it. I was scared to remember.", if: "truth" },
        { who: "tc", text: "The door is heavy tonight. Hidden things weigh a lot.", if: "hid" },
        { who: "bunty", text: "Aunty! I can see you! Hurry!" },
        { who: "aunty", text: "The doors, beta! Everyone is still inside!" },
      ],
      ask: "The doors are closing. Who gets out?",
      left: {
        label: "Hold the door",
        why: "Your arms keep the way home open.",
        doing: ["Hold it! I can see Aunty!", "Don't let go! I waited 28 years!", "Nearly! The clock is shaking!"],
        by: "bunty",
        after: [
          { who: "you", text: "I hid the phone, sir. I was scared. I am sorry.", if: "hid" },
          { who: "aunty", text: "You respected my seat, so I held your door. We are even.", if: "respect" },
          { who: "text", text: "The door stays open. Slowly, every head looks up." },
        ],
      },
      right: {
        label: "Cross alone",
        why: "Each lunge takes you further over the gap.",
        doing: ["Big step! Mind the gap!", "Don't look down. Look at Bunty.", "Last step! Platform is right there!"],
        by: "conductor",
        after: [{ who: "text", text: "You land on the platform with the box. Behind you, silence." }],
      },
      skipped: [{ who: "aunty", text: "Leave the door, beta. You brought us this far." }],
      hook: [
        { who: "text", text: "One bell rings across the platform." },
        { who: "text", text: "Everyone looks up at the clock." },
      ],
    },
  ],
  crush: [
    "That ladoo was round. Now it is a chapati.",
    "One ladoo has retired early. Slow down, save the rest.",
    "Arre, that ladoo had big dreams. Steady now, beta.",
    "Hear that? One ladoo just became powder. Smooth reps, beta.",
  ],
  rest: [
    "Take your breath, beta. The ladoos are resting too.",
    "Rest is allowed. I am right here with you.",
    "No hurry. Drink some water. We go when you are ready.",
  ],
  brake: [
    "Brake! Hold something! Not me!",
    "Red signal! Everybody lean, nobody fall!",
    "Sorry, sorry! Driver found the brake!",
  ],
  endings: {
    passenger: {
      title: "The New Passenger",
      clock: "00:58",
      lines: [
        { who: "aunty", text: "Come, sit. I kept this seat for Bunty. Tonight it is yours." },
        { who: "text", text: "You share a ladoo. Nobody asks you to hurry." },
        { who: "text", text: "The phone is in your hand. It is recording." },
        { who: "you", text: "Next rider, rest when you need to. Just don't give up on each other." },
        { who: "text", text: "Far away at Churchgate, someone picks up a box." },
      ],
      share: "I took a seat on the 00:58. The next ride is mine.",
    },
    secret: {
      title: "The Call Back",
      clock: "01:00",
      lines: [
        { who: "text", text: "The phone rings one last time. The screen says 1998." },
        { who: "aunty", text: "Hello? Who is this? My train has stopped, and I am so tired." },
        { who: "you", text: "Rest when you need to, Aunty. Just don't give up on each other." },
        { who: "bunty", text: "Aunty, remember my eighth birthday? You came. You were on time." },
        { who: "text", text: "01:00. For the first time, nobody is waiting." },
      ],
      share: "I called 1998. The clock finally reached 01:00.",
    },
    home: {
      title: "Everyone Home",
      clock: "00:59",
      lines: [
        { who: "text", text: "One bite each, and they remember. They walk out under your arms." },
        { who: "aunty", text: "Bunty? You were eight when I left home!" },
        { who: "bunty", text: "I am 36, Aunty. And I am still hungry." },
        { who: "text", text: "The clock moves. 00:59. In your hand, the phone starts recording." },
        { who: "you", text: "Next rider, rest when you need to. Just don't give up on each other." },
      ],
      share: "I brought the whole train home. The clock says 00:59.",
    },
    alone: {
      title: "Alone on the Platform",
      clock: "00:58",
      lines: [
        { who: "text", text: "You held the door, but too few ladoos were left to wake them.", if: "door" },
        { who: "text", text: "The doors shut. Only you and the box are outside.", unless: "door" },
        { who: "bunty", text: "You came! But where is Aunty?" },
        { who: "you", text: "Next rider, rest when you need to. Just don't give up on each other." },
        { who: "text", text: "You put down the phone. At Churchgate, a box starts ringing." },
      ],
      share: "The ladoos reached Bunty. Aunty did not. I am going back.",
    },
  },
  message: {
    half: "Don't stop moving. Everyone who stopped is still on this train...",
    whole: "Don't stop moving. Everyone who stopped is still on this train, so rest when you need to. Just don't give up on each other.",
  },
};
