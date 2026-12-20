"use client";

import React, { useState } from "react";
import { Mail, MapPin, Phone, Clock } from "lucide-react";
import type { PublicSiteSettings } from "@/lib/services/storefront";

export function ContactClient({ settings }: { settings: PublicSiteSettings }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState("Order Support");
  const [orderNumber, setOrderNumber] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccess("");
    setError("");

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          category,
          orderNumber,
          subject,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit your enquiry.");
        return;
      }
      setSuccess(data.message || "Enquiry submitted successfully.");
      setName("");
      setEmail("");
      setPhone("");
      setOrderNumber("");
      setSubject("");
      setMessage("");
    } catch {
      setError("Network error submitting your enquiry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-6 space-y-4">
            <h2 className="font-bold text-lg">Business &amp; Contact Details</h2>
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-xs font-semibold text-[var(--theme-muted)] block">
                  Brand Name
                </span>
                {settings.brandName} ({settings.brandIdentity})
              </p>

              <p>
                <span className="text-xs font-semibold text-[var(--theme-muted)] block">
                  Legal Business Name
                </span>
                {settings.legalBusinessName || "Pending merchant configuration in Admin Settings"}
              </p>

              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[var(--theme-primary)] mt-1 flex-shrink-0" />
                <div>
                  <span className="text-xs font-semibold text-[var(--theme-muted)] block">
                    Official Support Email
                  </span>
                  {settings.officialEmail || "Pending merchant configuration"}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[var(--theme-primary)] mt-1 flex-shrink-0" />
                <div>
                  <span className="text-xs font-semibold text-[var(--theme-muted)] block">
                    Customer Support Number
                  </span>
                  {settings.contactPhone || "Pending merchant configuration"}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[var(--theme-primary)] mt-1 flex-shrink-0" />
                <div>
                  <span className="text-xs font-semibold text-[var(--theme-muted)] block">
                    Support Hours
                  </span>
                  {settings.supportHours || "Pending merchant configuration"}
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[var(--theme-primary)] mt-1 flex-shrink-0" />
                <div>
                  <span className="text-xs font-semibold text-[var(--theme-muted)] block">
                    Registered Business Address
                  </span>
                  {settings.registeredAddress || "Pending merchant configuration"}
                  {settings.operatingAddress && (
                    <p className="text-xs text-[var(--theme-muted)] mt-1">
                      Operating Address: {settings.operatingAddress}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-bg)] p-6 sm:p-8 space-y-4"
          >
            <h2 className="font-bold text-xl">Send an Enquiry</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="tgd-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="tgd-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Phone (Optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit Indian mobile"
                  className="tgd-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Enquiry Type</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="tgd-input w-full px-3.5 py-2.5 text-sm"
                >
                  <option value="Order Support">Order Support</option>
                  <option value="Shipping">Shipping</option>
                  <option value="Payment">Payment</option>
                  <option value="Product">Product &amp; Sizing</option>
                  <option value="Returns">Returns &amp; Exchanges</option>
                  <option value="General">General</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Order Number (If applicable)</label>
                <input
                  type="text"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                  placeholder="TGD-..."
                  className="tgd-input w-full px-3.5 py-2.5 text-sm uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Subject *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="tgd-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5">Message *</label>
              <textarea
                required
                rows={5}
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="tgd-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}
            {success && (
              <p className="text-xs font-semibold text-emerald-700 rounded-[10px] bg-emerald-50 border border-emerald-200 p-3">
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="tgd-btn-primary px-8 py-3.5 text-sm disabled:opacity-60"
            >
              {submitting ? "Sending..." : "Submit Enquiry"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
