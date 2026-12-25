import { AuditFixPackPanel } from "../components/AuditFixPackPanel";
import { BuyFixPackCard } from "../components/BuyFixPackCard";

export default function Page() {
  return (
    <main
      style={{
        minHeight: "100vh",
        backgroundColor: "#f1f5f9",
        padding: "40px 16px",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      }}
    >
      <div style={{ maxWidth: "1040px", margin: "0 auto" }}>
        <h1
          style={{
            textAlign: "center",
            fontSize: "32px",
            fontWeight: 800,
            color: "#0f172a",
            margin: "0 0 24px 0",
            letterSpacing: "-0.02em",
          }}
        >
          SEO MVP Dashboard
        </h1>
        <AuditFixPackPanel />
        <BuyFixPackCard />
      </div>
    </main>
  );
}
