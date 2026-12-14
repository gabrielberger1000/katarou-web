import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { DeleteAccountSection } from "./DeleteAccount";

const mocks = vi.hoisted(() => ({ balance: vi.fn(), bought: vi.fn(), navigate: vi.fn() }));
vi.mock("../lib/credits", () => ({ loadCreditStatus: mocks.balance, hasBoughtCredits: mocks.bought }));
vi.mock("../lib/account", () => ({ deleteAccount: async () => ({ cleanupPending: true }) }));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navigate }));

it.each([null, 0, 7, "error"])("warns from the first possible confirmation through balance result %s", async (balance) => {
  let finish!: () => void;
  mocks.balance.mockReturnValue(new Promise((resolve, reject) => {
    finish = () => balance === "error" ? reject(Error("offline")) : resolve(balance == null ? null : { balance });
  }));
  mocks.bought.mockRejectedValue(new Error("offline"));
  let view!: ReactTestRenderer;
  await act(async () => { view = create(<DeleteAccountSection uid="me" hasProfile />); });
  await act(async () => { view.root.findByType("button").props.onClick(); });
  const content = () => JSON.stringify(view.toJSON());
  expect(content()).toContain("won't be refunded");
  await act(async () => { finish(); });
  if (balance === 7) expect(content()).toContain("(7), which aren't refunded");
  else if (balance === 0) expect(content()).not.toContain("refunded");
  else expect(content()).toContain("won't be refunded");
  await act(async () => { view.root.findByProps({className: "btn-danger sm"}).props.onClick(); });
  expect(mocks.navigate).toHaveBeenCalledWith("/", {
    replace: true, state: { accountDeleted: true, cleanupPending: true },
  });
  act(() => view.unmount());
});
