import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { ReportDialog } from "./ReportDialog";

const send = vi.hoisted(() => vi.fn());
vi.mock("../lib/contacts", () => ({ fileReport: send }));

it("sends once, protects a pending report and keeps the note for a safe retry", async () => {
  send.mockRejectedValueOnce(Error("private response"))
    .mockRejectedValueOnce(Error("report_limit_reached")).mockResolvedValueOnce(undefined);
  let view!: ReactTestRenderer;
  const target = { kind: "profile", userId: "11111111-1111-4111-8111-111111111111", name: "Alice" } as const;
  act(() => { view = create(<ReportDialog target={target} onClose={vi.fn()} />); });
  act(() => {
    view.root.findAllByType("input")[0]!.props.onChange();
    view.root.findByType("textarea").props.onChange({ target: { value: "My note" } });
  });
  const submit = () => view.root.findByProps({ className: "btn-primary sm" }).props.onClick();
  const preventDefault = vi.fn();
  act(() => { submit(); submit(); });
  act(() => view.root.findByType("dialog").props.onCancel({ preventDefault }));
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledOnce();
  await act(async () => {});
  expect(JSON.stringify(view.toJSON())).not.toContain("private response");
  expect(view.root.findByType("textarea").props.value).toBe("My note");
  await act(async () => { submit(); });
  expect(view.root.findByProps({ role: "alert" }).children.join("")).toContain("daily limit");
  await act(async () => { submit(); });
  expect(view.root.findAllByType("textarea")).toHaveLength(0);
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ notes: "My note", reported: target.userId }));
  act(() => view.unmount());
});
