import React from "react";
import { Link } from "react-router-dom";

const features = [
  {
    title: "Curated Collection",
    desc: "Over 200 carefully selected titles spanning 18 categories — from classic literature to modern bestsellers.",
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    title: "Smart Recommendations",
    desc: "Our TF-IDF and collaborative filtering engine suggests books you'll love based on your reading history.",
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
  },
  {
    title: "Secure Payments",
    desc: "Checkout safely with VNPay or cash-on-delivery. All transactions are protected and tracked in real time.",
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
  },
  {
    title: "Order Tracking",
    desc: "Follow your order through every step — from confirmed to shipped to delivered — with live status updates.",
    icon: (
      <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
  },
];

const About = () => {
  return (
    <div className="max-w-5xl mx-auto px-4 py-16 space-y-20">
      {}
      <section className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-slate-800 sm:text-5xl">
          About <span className="text-blue-600">findReads</span>
        </h1>
        <p className="max-w-2xl mx-auto text-lg text-slate-500 leading-relaxed">
          findReads is an online bookstore built with a modern full-stack architecture.
          We combine a fast React front-end with a Node.js + MySQL back-end to deliver a
          smooth, feature-rich book shopping experience.
        </p>
      </section>

      {}
      <section className="grid gap-8 sm:grid-cols-2">
        {features.map((f) => (
          <div
            key={f.title}
            className="flex gap-4 rounded-2xl border border-slate-100 bg-white/80 p-6 shadow-sm"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              {f.icon}
            </div>
            <div>
              <h3 className="font-semibold text-slate-800">{f.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">{f.desc}</p>
            </div>
          </div>
        ))}
      </section>

      {}
      <section className="text-center space-y-6">
        <h2 className="text-2xl font-bold text-slate-800">Tech Stack</h2>
        <div className="flex flex-wrap justify-center gap-3">
          {[
            "React 19", "Redux Toolkit", "Tailwind CSS", "Vite",
            "Node.js", "Express", "MySQL", "JWT Auth",
            "Socket.io", "VNPay", "TF-IDF / Collaborative Filtering",
          ].map((t) => (
            <span
              key={t}
              className="rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 text-sm font-medium text-slate-600"
            >
              {t}
            </span>
          ))}
        </div>
      </section>

      {}
      <section className="text-center space-y-4">
        <p className="text-slate-500">Ready to find your next read?</p>
        <Link
          to="/"
          className="inline-block rounded-full bg-blue-600 px-8 py-3 text-sm font-semibold text-white shadow hover:bg-blue-700 transition"
        >
          Browse Books
        </Link>
      </section>
    </div>
  );
};

export default About;
