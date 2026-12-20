export const samples = [
  [
    "Video · Inside the mind of a master procrastinator",
    "www.youtube.com/watch?v=arj7oStGLkU",
    "Psychology",
    "Finished",
  ],
  [
    "Thinking in React",
    "react.dev/learn/thinking-in-react",
    "React",
    "Reading",
  ],
  [
    "A guide to flexbox",
    "css-tricks.com/snippets/css/a-guide-to-flexbox/",
    "CSS",
    "Queue",
  ],
  ["The event loop", "javascript.info/event-loop", "JavaScript", "Finished"],
  [
    "Video · The power of vulnerability",
    "www.youtube.com/watch?v=iCvmsMzlF7o",
    "TED Talks",
    "Queue",
  ],
  [
    "Designing for accessibility",
    "www.w3.org/WAI/tips/designing/",
    "Design",
    "Reading",
  ],
  [
    "Data modeling in MongoDB",
    "www.mongodb.com/docs/manual/data-modeling/",
    "Database",
    "Queue",
  ],
  [
    "Video · What is a neural network?",
    "www.youtube.com/watch?v=aircAruvnKk",
    "Machine learning",
    "Reading",
  ],
  [
    "Learn web performance",
    "web.dev/learn/performance",
    "Performance",
    "Finished",
  ],
].map(([title, path, topic, status]) => ({
  title,
  url: "https://" + path,
  topic,
  status,
}));

export async function seed(db) {
  const links = db.collection("links");
  await links.createIndex({ url: 1 }, { unique: true });
  const result = await links.bulkWrite(
    samples.map((item) => ({
      updateOne: {
        filter: { url: item.url },
        update: { $setOnInsert: item },
        upsert: true,
      },
    })),
  );
  return result.upsertedCount;
}
