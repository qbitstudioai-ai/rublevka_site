import Link from "next/link";
import { miniAppHref } from "@/content/miniapp";
import { GuideFooter, GuideHeader } from "@/components/guide/guide-page";
import { StayForm } from "@/components/booking/stay-form";
import {
  publicContent,
  contactLinks,
  catalogFor,
  catalogAsset,
} from "@/server/cms/public";
import type { RoomLabels } from "@/content/stay-request";
import { isPublishedAccommodation } from "@/server/cms/model";
import { configuredMode } from "@/components/booking/provider";
export async function BookingContent({ mini = false }: { mini?: boolean }) {
  const [contacts, media, book, lodging] = await Promise.all([
    publicContent("contacts"),
    publicContent("media"),
    publicContent("book"),
    publicContent("prozhivanie"),
  ]);
  const contact = contactLinks(contacts);
  const catalog = catalogFor(media.items);
  const cover = book.chapters[0];
  const labels: RoomLabels = {};
  for (const item of lodging.items) {
    if (item.room && isPublishedAccommodation(item)) labels[item.room] = item.name;
  }
  return (
    <div className={mini ? "guest-guide" : "guest-guide storybook"}>
      <a className="guide-skip" href="#guest-content">К выбору дат</a>
      {!mini && <GuideHeader />}
      <main className="guide-body stay-main" id="guest-content">
        <Link href={mini ? miniAppHref("/prozhivanie") : "/prozhivanie"} className="back-to-book">
          ← К домам и номерам
        </Link>
        <h1>Выбрать даты</h1>
        <StayForm
          mode={configuredMode(process.env.BOOKING_PROVIDER)}
          contact={{ tel: contact.tel, email: contact.email }}
          roomLabels={labels}
          photo={
            catalog["house-oaks"] ??
            catalogAsset(
              catalog,
              cover.layout === "manifesto" ? lodging.photo : cover.photo ?? lodging.photo,
            )
          }
        />
      </main>
      {!mini && <GuideFooter contact={contact} />}
    </div>
  );
}
