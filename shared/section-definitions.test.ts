import assert from "node:assert/strict";
import test from "node:test";
import { insertPageSchema, updatePageSchema } from "./schema/pages.js";
import {
  managedPageSectionSchema,
  migrateManagedSection,
  registeredSectionTypes,
  sectionDefinitionMetadata,
  sectionPropsSchemas,
  sectionStarterProps,
} from "./section-definitions.js";

test("renaming a page leaves its saved sections, language and visibility intact", () => {
  const savedPage = { name: "Original", sections: [{ type: "reviews", props: {} }], language: "en", isActive: false };
  const patch = updatePageSchema.parse({ name: "New name" });
  assert.deepEqual({ ...savedPage, ...patch }, { ...savedPage, name: "New name" });
  assert.deepEqual(updatePageSchema.parse({ sections: [], language: "pt", isActive: true }), {
    sections: [], language: "pt", isActive: true,
  });
  assert.equal(updatePageSchema.safeParse({ language: "fr" }).success, false);
  assert.deepEqual(insertPageSchema.parse({ slug: "new-page", name: "New page" }), {
    slug: "new-page", name: "New page", sections: [], language: "pt", isActive: true,
  });
});

test("every registered section has schema and metadata", () => {
  assert.deepEqual(
    [...registeredSectionTypes].sort(),
    Object.keys(sectionDefinitionMetadata).sort(),
  );
  assert.deepEqual(
    [...registeredSectionTypes].sort(),
    Object.keys(sectionPropsSchemas).sort(),
  );
});

test("every admin starter is immediately valid", () => {
  for (const type of registeredSectionTypes) {
    const result = sectionPropsSchemas[type].safeParse(sectionStarterProps[type]);
    assert.equal(result.success, true, `${type} starter props must validate`);
  }
});

test("unknown section types are rejected", () => {
  const result = managedPageSectionSchema.safeParse({ type: "notRegistered", props: {} });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.deepEqual(result.error.issues[0]?.path, ["type"]);
  }
});

test("invalid props retain their field path", () => {
  const result = managedPageSectionSchema.safeParse({
    type: "featureGrid",
    version: 1,
    props: { heading: "Example", items: [] },
  });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(result.error.issues.some((issue) => issue.path.join(".") === "props.items"));
  }
});

test("unsupported persisted versions are rejected", () => {
  const result = managedPageSectionSchema.safeParse({ type: "reviews", version: 99, props: {} });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.ok(result.error.issues.some((issue) => issue.path.join(".") === "version"));
  }
});

test("missing version remains compatible with existing stored pages", () => {
  const result = managedPageSectionSchema.safeParse({ type: "reviews", props: {} });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.version, sectionDefinitionMetadata.reviews.version);
  }
});

test("migration normalization is idempotent for current definitions", () => {
  const once = migrateManagedSection({ type: "reviews", props: {} });
  const twice = migrateManagedSection(once);
  assert.deepEqual(once, { type: "reviews", version: 1, props: {} });
  assert.deepEqual(twice, once);
});

test("our services supports an ordered mix of existing products and services", () => {
  const result = sectionPropsSchemas.ourServices.safeParse({
    title: "For your barbershop",
    items: [
      { source: "product", slug: "scheduling-system" },
      { source: "service", title: "Paid Advertising" },
    ],
  });
  assert.equal(result.success, true);
});

test("industry hero is configurable without a page-specific component", () => {
  const result = sectionPropsSchemas.heroWebsites.safeParse({
    layout: "industry",
    eyebrow: "Built for Salons",
    headlineLines: [
      { text: "More time for your clients." },
      { text: "Less time on the phone.", accent: true },
    ],
    mediaItems: [
      {
        imageUrl: "/salons/hero.webp",
        imageAlt: "A stylist serving a client.",
        imageWidth: 1200,
        imageHeight: 900,
        focalPoint: "center",
      },
    ],
    mediaAspectRatio: "4:3",
    mediaRadius: "medium",
    carouselAutoplayMs: 7000,
  });

  assert.equal(result.success, true);
});

test("industry hero rejects media without a usable image URL", () => {
  const result = sectionPropsSchemas.heroWebsites.safeParse({
    layout: "industry",
    mediaItems: [{ imageAlt: "Missing image" }],
  });

  assert.equal(result.success, false);
});

test("AI reception template keeps industry copy and channels data-driven", () => {
  const result = sectionPropsSchemas.aiReception.safeParse({
    eyebrow: "AI reception for salons",
    heading: "Keep answering while you serve a client",
    imageUrl: "/salons/ai-reception.webp",
    imageWidth: 1280,
    imageHeight: 853,
    channels: [
      {
        icon: "phone",
        title: "Phone calls",
        description: "Answers common questions.",
        actionLabel: "Hear a real call",
        actionHref: "tel:+12245516131",
      },
      {
        icon: "imessage",
        icons: ["imessage", "facebook", "instagram", "whatsapp", "messenger"],
        title: "Social messages",
        description: "Responds to new inquiries.",
      },
    ],
    bandTone: "steel",
  });

  assert.equal(result.success, true);
});
