import React, { useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  ExternalLink,
  Link2,
  Plus,
  Radio,
  ShieldAlert,
  UserMinus,
  Users,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import type { Trip } from '../../types/travel';

interface CollaborationPanelProps {
  trip: Trip;
}

export const CollaborationPanel: React.FC<CollaborationPanelProps> = ({ trip }) => {
  const { currentUser, generateInviteLink, revokeInviteLink, removeMember } = useTrips();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isOwner = trip.ownerId === currentUser.id;
  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  const buildInviteUrl = (token: string) =>
    `${window.location.origin}${window.location.pathname}?invite=${token}`;

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Live Real-Time Sync Info Banner (FR-029) */}
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Radio className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5 animate-pulse" />
          <div>
            <h3 className="text-sm font-bold text-emerald-950">
              Real-Time Collaboration Active (Local Multi-Tab Sync)
            </h3>
            <p className="text-xs text-emerald-800 mt-0.5">
              Changes to itineraries, routes, and shared expenses sync instantly across open tabs.
              {isLocalhost
                ? ' Because you are on localhost, click "Test in New Tab" on any link below to join as a friend and type their name! (Once deployed online, anyone on any device can open the link.)'
                : ' Share any active invite link below so friends can type their name and join.'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Members List (FR-028, FR-030) */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              Trip Members ({trip.members.length})
            </h2>
            <span className="text-xs text-slate-400">All members can view &amp; edit</span>
          </div>

          <div className="space-y-2.5">
            {trip.members.map((member) => {
              const memberIsOwner = member.role === 'owner';
              const isSelf = member.userId === currentUser.id;
              return (
                <div
                  key={member.userId}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl text-xs font-bold text-white flex items-center justify-center shrink-0"
                      style={{ backgroundColor: member.avatarColor }}
                    >
                      {member.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {member.name} {isSelf && <span className="text-slate-400">(You)</span>}
                        </p>
                        {memberIsOwner && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            <Crown className="w-3 h-3" /> Owner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{member.email}</p>
                    </div>
                  </div>

                  {isOwner && !memberIsOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remove ${member.name} from "${trip.name}"?`)) {
                          removeMember(trip.id, member.userId);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Invitation Links (FR-026, FR-027, FR-030) */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-teal-700" />
              Invitation Links
            </h2>
            {isOwner && (
              <button
                type="button"
                onClick={() => generateInviteLink(trip.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Link
              </button>
            )}
          </div>

          {!isOwner && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
              Only the trip owner can generate or revoke invitation links and remove members.
            </div>
          )}

          {trip.inviteLinks.length === 0 ? (
            <div className="text-center py-6 space-y-3">
              <p className="text-xs text-slate-500">No invitation links generated yet.</p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => generateInviteLink(trip.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create First Invite Link
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {trip.inviteLinks.map((link) => {
                const url = buildInviteUrl(link.token);
                const copied = copiedId === link.id;
                return (
                  <div
                    key={link.id}
                    className={`p-3.5 rounded-xl border ${
                      link.revoked
                        ? 'bg-slate-50 border-slate-200 opacity-60'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <code className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-bold text-xs">
                          {link.token}
                        </code>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            link.revoked
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {link.revoked ? 'Revoked' : 'Active'}
                        </span>
                      </div>

                      {!link.revoked && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(link.id, url)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
                          >
                            {copied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copy
                              </>
                            )}
                          </button>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-teal-50 text-teal-800 hover:bg-teal-100"
                            title="Open this invite link in a new tab to test joining with a custom name"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Test Tab
                          </a>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => revokeInviteLink(trip.id, link.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <Ban className="w-3.5 h-3.5" /> Revoke
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-1.5">{url}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
