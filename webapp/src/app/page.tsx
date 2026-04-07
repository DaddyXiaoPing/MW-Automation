import React from "react";

// Mock Data for the prototype
const recentLeads = [
  { id: 1, name: "Sarah Jenkins", project: "Modern Kitchen Overlay", status: "Quote Pending", amount: "$14,500", date: "Today" },
  { id: 2, name: "Michael Chang", project: "Full Island Refit", status: "Site Visit Booked", amount: "$22,000", date: "Yesterday" },
  { id: 3, name: "Emma Woodhouse", project: "Cabinet Replacements", status: "Design Phase", amount: "$8,200", date: "Oct 24" },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white font-sans selection:bg-indigo-500/30">
      
      {/* Background ambient light effects */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-indigo-600/20 blur-[120px]"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/10 blur-[120px]"></div>
      </div>

      {/* Main Layout */}
      <div className="flex h-screen overflow-hidden">
        
        {/* Sidebar */}
        <aside className="w-64 border-r border-white/10 bg-white/5 backdrop-blur-xl flex flex-col hidden md:flex">
          <div className="h-16 flex items-center px-6 border-b border-white/10">
            <div className="w-8 h-8 rounded bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center font-bold text-sm tracking-tighter">
              MW
            </div>
            <span className="ml-3 font-semibold tracking-wide text-sm text-gray-200">Kitchen Design</span>
          </div>
          
          <nav className="flex-1 px-4 py-6 space-y-2">
            <a href="#" className="flex items-center px-3 py-2.5 bg-indigo-500/20 text-indigo-300 rounded-lg text-sm font-medium transition-all shadow-[0_0_15px_rgba(99,102,241,0.1)] border border-indigo-500/30">
              <svg className="w-4 h-4 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
              Dashboard
            </a>
            <a href="#" className="flex items-center px-3 py-2.5 text-gray-400 hover:text-gray-200 hover:bg-white/5 rounded-lg text-sm font-medium transition-all">
              <svg className="w-4 h-4 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              Leads & CRM
            </a>
            <a href="#" className="flex items-center px-3 py-2.5 text-gray-400 hover:text-gray-200 hover:bg-white/5 rounded-lg text-sm font-medium transition-all">
              <svg className="w-4 h-4 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              Quotes
            </a>
            <a href="#" className="flex items-center px-3 py-2.5 text-gray-400 hover:text-gray-200 hover:bg-white/5 rounded-lg text-sm font-medium transition-all">
              <svg className="w-4 h-4 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              Site Visits
            </a>
          </nav>
        </aside>

        {/* Top Header & Main Content */}
        <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
          
          {/* Header */}
          <header className="h-16 border-b border-white/10 flex items-center justify-between px-8 backdrop-blur-md bg-black/40 z-10">
            <h2 className="text-lg font-medium text-gray-200 tracking-tight">Overview</h2>
            <div className="flex items-center gap-4">
              <button className="h-9 px-4 text-sm font-medium bg-white text-black rounded-full hover:bg-gray-200 transition-colors shadow-lg shadow-white/10">
                + New Lead
              </button>
            </div>
          </header>

          {/* Dashboard Scroll Area */}
          <div className="flex-1 overflow-auto p-8 z-0">
            <div className="max-w-5xl mx-auto space-y-8">
              
              {/* Welcome Section */}
              <div>
                <h1 className="text-3xl font-semibold tracking-tight">Welcome back.</h1>
                <p className="text-gray-400 mt-1">Here is what is happening with your kitchen projects today.</p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  { label: "Active Leads", value: "24", trend: "+12% from last month" },
                  { label: "Quotes Pending", value: "7", trend: "3 require follow-up" },
                  { label: "Revenue Pipeline", value: "$142,500", trend: "+$24k from last week", highlight: true },
                ].map((stat, i) => (
                  <div key={i} className={`p-6 rounded-2xl border ${stat.highlight ? 'bg-gradient-to-br from-indigo-900/40 to-black border-indigo-500/30' : 'bg-white/5 border-white/10'} backdrop-blur-sm shadow-xl`}>
                    <p className="text-sm font-medium text-gray-400 mb-2">{stat.label}</p>
                    <h3 className="text-3xl font-bold tracking-tight mb-1">{stat.value}</h3>
                    <p className={`text-xs ${stat.highlight ? 'text-indigo-400' : 'text-gray-500'}`}>{stat.trend}</p>
                  </div>
                ))}
              </div>

              {/* Recent Leads Table Module */}
              <div className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden shadow-2xl">
                <div className="p-6 border-b border-white/10 flex justify-between items-center">
                  <h3 className="text-lg font-medium">Recent Leads</h3>
                  <button className="text-sm text-indigo-400 hover:text-indigo-300 font-medium transition-colors">View all</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-black/40 text-gray-400">
                      <tr>
                        <th className="px-6 py-4 font-medium">Client Name</th>
                        <th className="px-6 py-4 font-medium">Project Focus</th>
                        <th className="px-6 py-4 font-medium">Status</th>
                        <th className="px-6 py-4 font-medium">Est. Value</th>
                        <th className="px-6 py-4 font-medium">Last Contact</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {recentLeads.map((lead) => (
                        <tr key={lead.id} className="hover:bg-white/5 transition-colors group cursor-pointer">
                          <td className="px-6 py-4 font-medium text-gray-200">{lead.name}</td>
                          <td className="px-6 py-4 text-gray-400">{lead.project}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-medium border
                              ${lead.status === 'Quote Pending' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : ''}
                              ${lead.status === 'Site Visit Booked' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : ''}
                              ${lead.status === 'Design Phase' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : ''}
                            `}>
                              {lead.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-gray-300">{lead.amount}</td>
                          <td className="px-6 py-4 text-gray-500 group-hover:text-gray-400 transition-colors flex justify-between items-center">
                            {lead.date}
                            <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                               <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
