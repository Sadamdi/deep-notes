// Turns one spoken lesson step into the short idea Bubi builds as a 3D block. Plain text work, so it is testable.
const LEAD = /^(nah|jadi|oke|baik|baiklah|pertama|kedua|ketiga|selanjutnya|terakhir|intinya|ingat|misalnya|contohnya|sekarang|lalu|kemudian|perhatikan|coba)[,!\s]+/i;

const GREETING = /^(halo|hai|hi|selamat|mari|yuk|ayo|oke|baik)\b[^.!?]*[.!?]?$/i;

/** The concept a sentence is about: the subject of a definition, or its opening words. */
export function keyIdea(say: string) {
  // greetings carry no idea: use the first sentence that is not one
  const sentences = say.trim().split(/(?<=[.!?])\s+/);
  const first = sentences.find((sentence) => !GREETING.test(sentence.trim())) ?? sentences[0] ?? say;
  let text = first.replace(/[*_"“”]/g, "").trim();
  for (let i = 0; i < 3; i += 1) text = text.replace(LEAD, "");
  const definition = text.match(/^(.{3,60}?)\s+(adalah|merupakan|yaitu|ialah|berarti|disebut)\s/i);
  if (definition) text = definition[1]!;
  const words = text.replace(/[.!?,;:]+$/, "").split(/\s+/).filter(Boolean);
  const short = words.slice(0, 6).join(" ");
  const idea = words.length > 6 ? `${short}…` : short;
  return idea ? idea[0]!.toUpperCase() + idea.slice(1) : "Ide penting";
}
