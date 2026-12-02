import { Component, type ReactNode } from "react";

/**
 * Around a part of the screen fetched on demand (React.lazy): offline, or
 * after a release replaced its file, the fetch fails, and this shows
 * `message` in its place instead of emptying the page.
 */
export class LoadFailed extends Component<
  { message: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="alert" className="rounded-[9px] bg-surface px-3 py-2 text-sm text-danger">
        {this.props.message}
      </p>
    );
  }
}
