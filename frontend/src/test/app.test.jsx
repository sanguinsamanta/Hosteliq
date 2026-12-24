import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

// A stand-in for Firebase: each watcher immediately reports what is in `store`.
const store = vi.hoisted(() => ({}));
vi.mock("../lib/api", () => {
  const watch = (key) => (cb) => { cb(store[key]); return () => {}; };
  const fns = ["submitApplication", "reviewApplication", "returnApplication", "addHostel", "deleteHostel",
    "addRooms", "deleteRoom", "saveSettings", "previewAllocation", "publishAllocation", "setWithdrawn",
    "explainMyResult", "signIn", "signOut"];
  return {
    ...Object.fromEntries(fns.map((f) => [f, vi.fn(async () => ({}))])),
    messageFor: (e) => e.message,
    watchUser: watch("user"),
    watchSettings: watch("settings"),
    watchApplication: () => watch("application"),
    watchResult: () => watch("result"),
    watchApplications: watch("applications"),
    watchResults: watch("results"),
    watchHostels: watch("hostels"),
    watchRooms: watch("rooms"),
  };
});

import App from "../App";
import { parseRoomNumbers } from "../admin/HostelsTab";
import * as api from "../lib/api";
import { DEFAULT_SETTINGS } from "../lib/constants";

const at = (ms) => ({ toMillis: () => ms });
const application = (over) => ({
  id: "s1", uid: "s1", name: "Meera Joshi", email: "meera@college.test", rollNumber: "24CS010",
  hostelType: "girls", year: 2, distanceKm: 120, medical: false, incomeBand: "low", pastUsage: false,
  roomPreferences: ["single", "double", "triple"], status: "submitted", review: null, reviewNote: "",
  createdAt: at(1), updatedAt: at(1), ...over,
});
const result = (over) => ({
  id: "s1", uid: "s1", status: "allocated", score: 52, rank: 1, groupSize: 4, hostelType: "girls",
  hostelName: "Kaveri", roomId: "k_102", roomNumber: "102", roomType: "double", preferenceRank: 2,
  waitlistPosition: null, kept: false, explanation: "You scored 52.", aiExplanation: null,
  breakdown: ["distance", "year", "medical", "income", "pastUsage"].map((key) => ({ key, points: 10, max: 20, confirmed: key !== "income" })),
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(store, {
    user: { uid: "s1", name: "Meera Joshi", email: "meera@college.test", isAdmin: false },
    settings: { ...DEFAULT_SETTINGS, applicationsOpen: true },
    application: null, result: null, applications: [], results: [], hostels: [], rooms: [],
  });
});
const asAdmin = () => { store.user = { uid: "a", name: "Office", email: "office@college.test", isAdmin: true }; };

test("signed-out visitors can only sign in", async () => {
  store.user = null;
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
  expect(api.signIn).toHaveBeenCalled();
});

test("students never see the hostel office screens", () => {
  render(<App />);
  expect(screen.queryByRole("navigation", { name: "Hostel office" })).toBeNull();
});

test("nothing that affects the score is chosen for the student", async () => {
  render(<App />);
  for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
  await userEvent.click(screen.getByRole("button", { name: "Send application" }));
  expect(api.submitApplication).not.toHaveBeenCalled();
});

test("what the student picks is exactly what is sent", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText("Roll number"), "24CS010");
  await user.click(screen.getByLabelText("Girls’ hostel"));
  await user.click(screen.getByLabelText("2nd year"));
  await user.type(screen.getByLabelText(/Distance from home to campus/), "120.5");
  await user.click(screen.getByLabelText("Low"));
  const pick = async (group, label) =>
    user.click(within(screen.getByRole("group", { name: group })).getByLabelText(label));
  await pick(/medical need/, "No");
  await pick(/hostel room before/, "Yes");
  await user.click(screen.getByRole("button", { name: "Move Triple sharing up" }));
  await user.click(screen.getByRole("button", { name: "Send application" }));
  await waitFor(() => expect(api.submitApplication).toHaveBeenCalled());
  expect(api.submitApplication.mock.calls[0][1]).toMatchObject({
    name: "Meera Joshi", hostelType: "girls", year: 2, distanceKm: "120.5", incomeBand: "low",
    medical: false, pastUsage: true, roomPreferences: ["single", "triple", "double"],
  });
});

test("a failed send says so and keeps the form", async () => {
  store.application = application({ status: "returned", reviewNote: "Fix your year" });
  api.submitApplication.mockRejectedValueOnce(new Error("Couldn’t reach the server."));
  render(<App />);
  expect(screen.getByText("Fix your year")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Send changes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t reach the server.");
  expect(screen.getByLabelText("Roll number")).toHaveValue("24CS010");
});

test("the wrong email domain and closed applications are explained", () => {
  store.settings = { ...store.settings, collegeDomain: "iit.ac.in" };
  const { unmount } = render(<App />);
  expect(screen.getByRole("heading", { name: "Use your college account" })).toBeInTheDocument();
  unmount();
  store.settings = { ...DEFAULT_SETTINGS };
  render(<App />);
  expect(screen.getByRole("heading", { name: "Applications are closed" })).toBeInTheDocument();
});

test("a result shows the room, the points and unconfirmed claims", () => {
  store.result = result();
  render(<App />);
  expect(screen.getByRole("heading", { name: /Room ?102/ })).toBeInTheDocument();
  expect(screen.getByText("Double sharing, your second choice")).toBeInTheDocument();
  expect(screen.getByText("Not confirmed")).toBeInTheDocument();
});

test("an admin confirms claims one by one", async () => {
  asAdmin();
  store.applications = [application()];
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: /Meera Joshi/ }));
  await userEvent.click(screen.getByLabelText(/Family income/));
  await userEvent.click(screen.getByRole("button", { name: "Mark as reviewed" }));
  expect(api.reviewApplication).toHaveBeenCalledWith("s1", {
    distance: false, year: false, medical: false, income: true, pastUsage: false,
  });
});

test("rules can only be saved when they add up to 100", async () => {
  asAdmin();
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Rules" }));
  const save = screen.getByRole("button", { name: "Save rules" });
  const distance = screen.getByLabelText("Distance from home");
  await userEvent.clear(distance);
  await userEvent.type(distance, "50");
  expect(save).toBeDisabled();
  await userEvent.clear(distance);
  await userEvent.type(distance, "30");
  await userEvent.click(save);
  expect(api.saveSettings.mock.calls[0][0].weights.distance).toBe(30);
  expect(await screen.findByText("Rules saved.")).toBeInTheDocument();
});

test("publishing needs a preview without blockers", async () => {
  asAdmin();
  store.applications = [application({ status: "reviewed" })];
  const groups = { boys: { applicants: 0, beds: 0, allocated: 0, waitlisted: 0 }, girls: { applicants: 1, beds: 2, allocated: 1, waitlisted: 0 } };
  api.previewAllocation.mockResolvedValueOnce({ results: [result()], groups, returned: 0, blockers: ["Close them first."], fingerprint: "x" });
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Allocation" }));
  await userEvent.click(screen.getByRole("button", { name: "Preview allocation" }));
  expect(await screen.findByText("Close them first.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Publish/ })).toBeNull();

  api.previewAllocation.mockResolvedValueOnce({ results: [result()], groups, returned: 0, blockers: [], fingerprint: "abc" });
  api.publishAllocation.mockResolvedValueOnce({ published: 1 });
  await userEvent.click(screen.getByRole("button", { name: "Preview allocation" }));
  await userEvent.click(await screen.findByRole("button", { name: "Publish results to students" }));
  expect(api.publishAllocation).toHaveBeenCalledWith({ keepExisting: true, fingerprint: "abc" });
});

test("room numbers accept lists and ranges", () => {
  expect(parseRoomNumbers("101-103, G2,101")).toEqual(["101", "102", "103", "G2"]);
  expect(parseRoomNumbers("001-002")).toEqual(["001", "002"]);
  for (const bad of ["", "5-1", "1-5000", "a b", "x/y"]) expect(() => parseRoomNumbers(bad)).toThrow();
});
