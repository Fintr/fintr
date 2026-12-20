import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

import ImageGallery from "./ImageGallery";

const fetchAttachmentBlob = vi.fn();

vi.mock("@/hooks/useAuthApi", () => ({
  useAuthApi: () => ({
    api: { get: vi.fn() },
    isAuthenticated: true,
  }),
}));

vi.mock("@/services/attachments/download-remote", () => ({
  fetchAttachmentBlob: (...args: unknown[]) => fetchAttachmentBlob(...args),
}));

vi.mock("@/components/ui/ImageLightbox", () => ({
  default: () => null,
}));

describe("ImageGallery", () => {
  const storageUrl =
    "https://storage.googleapis.com/fintr-production/spaces/space-1/Screenshot 2026-12-18 at 1.14.31 AM.png";

  beforeEach(() => {
    fetchAttachmentBlob.mockReset();
    fetchAttachmentBlob.mockResolvedValue(
      new Blob(["ticket-image"], { type: "image/png" }),
    );

    if (typeof URL.createObjectURL !== "function") {
      Object.defineProperty(URL, "createObjectURL", {
        writable: true,
        value: vi.fn(() => "blob:ticket-attachment"),
      });
    } else {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:ticket-attachment");
    }

    if (typeof URL.revokeObjectURL !== "function") {
      Object.defineProperty(URL, "revokeObjectURL", {
        writable: true,
        value: vi.fn(),
      });
    } else {
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads private storage images through the authenticated download proxy", async () => {
    render(
      <ImageGallery
        images={[
          {
            url: storageUrl,
            filename: "Screenshot 2026-12-18 at 1.14.31 AM.png",
          },
        ]}
      />,
    );

    const image = await screen.findByRole("img", {
      name: "Screenshot 2026-12-18 at 1.14.31 AM.png",
    });

    await waitFor(() => {
      expect(image).toHaveAttribute("src", "blob:ticket-attachment");
    });
    expect(fetchAttachmentBlob).toHaveBeenCalledWith(
      storageUrl,
      expect.anything(),
    );
  });
});
