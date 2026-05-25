import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Shield, CheckSquare, Calendar, FileText, Bell, 
  MapPin, Phone, Mail, Award, BookOpen, Users,
  ChevronRight, ArrowRight, Clock, Map, ChevronLeft, Quote
} from 'lucide-react';
import api, { BACKEND_URL } from '../utils/api';

const TESTIMONIALS = [
  {
    id: 1,
    name: "SUO Rohit Sharma",
    role: "Senior Under Officer (Batch 2023-25)",
    camp: "Republic Day Camp (RDC) Delhi",
    quote: "NCC at AIT Pune transformed me from a quiet recruit into a confident leader. Commanding the unit and marching at the Rajpath (Kartavya Path) was the proudest moment of my life. The values of self-discipline, time management, and resilience that I learned here will guide me forever.",
    avatarColor: "bg-navy text-gold",
    initials: "RS"
  },
  {
    id: 2,
    name: "UO Sneha Patil",
    role: "Under Officer (Batch 2024-26)",
    camp: "Thal Sainik Camp (TSC) Delhi",
    quote: "Training for TSC was rigorous, pushing our physical and mental limits daily in obstacle courses, map reading, and firing. The support of our ANO and seniors made it possible. NCC teaches you that there are no limits to what you can achieve when you work as a team.",
    avatarColor: "bg-ncc-red text-white",
    initials: "SP"
  },
  {
    id: 3,
    name: "Sgt Amit Vikram",
    role: "Sergeant (Batch 2023-25)",
    camp: "All India Sikkim Trekking Camp",
    quote: "The adventure camps are where you build true comradeship. Trekking through the rugged terrain of Sikkim with cadets from all over the country taught me national integration and mutual respect. The leadership training in the unit is top-notch.",
    avatarColor: "bg-gold text-navy",
    initials: "AV"
  }
];

export default function Home() {
  const navigate = useNavigate();
  const [notices, setNotices] = useState([]);
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    // Fetch notices for notice board preview
    api.get('/notices/all')
      .then(res => {
        if (res.success) {
          setNotices(res.notices.slice(0, 4)); // Show top 4
        }
      })
      .catch(err => console.error('Error loading notices on home page:', err));
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveTestimonial((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!fullName || !email || !subject || !message) {
      setErrorMsg('Please fill in all fields');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await api.post('/contact', { fullName, email, subject, message });
      if (res.success) {
        setSuccessMsg('Thank you! Your message has been sent successfully.');
        setFullName('');
        setEmail('');
        setSubject('');
        setMessage('');
      } else {
        setErrorMsg(res.message || 'Failed to send message.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'An error occurred while sending your message.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="min-h-screen bg-[#F5F6F8] font-poppins flex flex-col text-navy">
      
      {/* 1. Top Navbar */}
      <nav class="sticky top-0 z-50 bg-[#FFFFFF] border-b border-gray-100 shadow-sm px-6 py-4 flex items-center justify-between">
        <div class="flex items-center space-x-3 cursor-pointer" onClick={() => navigate('/')}>
          {/* Logo Badge */}
          <img src="/ncc-logo.png" alt="NCC Logo" class="h-10 w-auto object-contain" />
          <div>
            <h1 class="text-base md:text-lg font-bold font-rajdhani leading-none tracking-wide text-navy uppercase">
              AIT Pune NCC Unit
            </h1>
            <p class="text-xs text-gray-500 font-inter font-medium leading-none mt-1">
              2 MH NCC BN
            </p>
          </div>
        </div>
        
        <div class="hidden lg:flex items-center space-x-8 font-inter text-sm font-semibold">
          <a href="#about" class="text-navy hover:text-ncc-red transition-colors">About</a>
          <a href="#activities" class="text-navy hover:text-ncc-red transition-colors">Activities</a>
          <a href="#achievements" class="text-navy hover:text-ncc-red transition-colors">Achievements</a>
          <a href="#notices" class="text-navy hover:text-ncc-red transition-colors flex items-center space-x-1">
            <span>Notices</span>
            {notices.some(n => n.priority === 'Urgent') && (
              <span class="h-2 w-2 rounded-full bg-ncc-red inline-block animate-pulse"></span>
            )}
          </a>
          <a href="#contact" class="text-navy hover:text-ncc-red transition-colors">Contact</a>
        </div>

        <div class="flex items-center space-x-3">
          <button 
            onClick={() => navigate('/login')}
            class="px-4 py-2 border-2 border-navy text-navy font-semibold rounded-lg text-sm hover:bg-navy hover:text-white transition-all cursor-pointer font-inter"
          >
            Portal Login
          </button>
          <button 
            onClick={() => navigate('/register')}
            class="px-4 py-2 bg-navy text-white font-semibold rounded-lg text-sm border-2 border-navy hover:bg-ncc-red hover:border-ncc-red transition-all cursor-pointer shadow-md font-inter"
          >
            Cadet Enrollment
          </button>
        </div>
      </nav>

      {/* 2. Hero Section */}
      <section class="relative bg-gradient-to-br from-navy via-[#112a4c] to-[#08182b] text-white py-16 lg:py-24 px-6 md:px-12 overflow-hidden">
        {/* Subtle decorative background meshes */}
        <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-ncc-red/10 via-transparent to-transparent"></div>
        <div class="absolute -left-32 -bottom-32 w-96 h-96 rounded-full bg-gold/5 blur-3xl"></div>

        <div class="relative z-10 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Typography & CTAs */}
          <div class="lg:col-span-7 text-center lg:text-left">
            <span class="px-4 py-1.5 bg-ncc-red/20 border border-ncc-red/30 rounded-full text-ncc-red font-semibold text-xs md:text-sm tracking-wider uppercase inline-block mb-6 font-inter">
              National Cadet Corps • College Unit
            </span>
            <h2 class="text-3xl md:text-5xl lg:text-6xl font-bold font-rajdhani uppercase tracking-wide leading-tight mb-4">
              National Cadet Corps – AIT Pune
            </h2>
            <p class="text-gold text-lg md:text-2xl font-rajdhani font-semibold tracking-widest uppercase mb-6">
              Discipline, Leadership, Service
            </p>
            <p class="text-gray-300 font-inter max-w-2xl mx-auto lg:mx-0 text-sm md:text-base leading-relaxed mb-10">
              Fostering character, camaraderie, discipline, and selfless service among the youth. 
              The NCC Unit of Army Institute of Technology, Pune training under the 2 MH NCC BN, 
              equips cadets to be leaders and responsible citizens of tomorrow.
            </p>
            
            <div class="flex flex-col sm:flex-row items-center justify-center lg:justify-start space-y-4 sm:space-y-0 sm:space-x-4">
              <button 
                onClick={() => navigate('/login')} 
                class="w-full sm:w-auto px-8 py-3.5 bg-ncc-red text-white hover:bg-white hover:text-navy transition-all font-semibold rounded-lg shadow-lg flex items-center justify-center space-x-2 cursor-pointer font-inter text-base"
              >
                <span>Access Cadet Portal</span>
                <ArrowRight size={18} />
              </button>
              <button 
                onClick={() => navigate('/register')} 
                class="w-full sm:w-auto px-8 py-3.5 bg-transparent border-2 border-gold hover:bg-gold hover:text-navy text-gold transition-all font-semibold rounded-lg cursor-pointer font-inter text-base"
              >
                <span>New Cadet Enrollment</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </div>

          {/* Right Column: Premium Collage / Campus Photo Card */}
          <div class="lg:col-span-5 flex justify-center">
            <div class="relative group max-w-md w-full">
              {/* Gold backing border effect */}
              <div class="absolute -inset-2 bg-gradient-to-r from-gold/45 to-gold/10 rounded-2xl blur opacity-75 group-hover:opacity-100 transition duration-1000 group-hover:duration-200"></div>
              
              {/* Main image container */}
              <div class="relative bg-[#08182b] border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
                <img 
                  src="/ait-campus.png" 
                  alt="AIT Pune Campus Parade Ground" 
                  class="w-full h-80 object-cover object-center transform group-hover:scale-105 transition-all duration-700 ease-out filter brightness-95 group-hover:brightness-100"
                />
                {/* Floating caption card */}
                <div class="absolute bottom-4 left-4 right-4 bg-navy/80 backdrop-blur-md border border-white/10 p-3.5 rounded-xl text-center">
                  <span class="text-gold font-bold font-rajdhani uppercase text-xs tracking-wider">AIT Pune Campus Parade Ground</span>
                  <p class="text-[10px] text-gray-300 font-inter mt-0.5">Official training ground of the 2 MH NCC BN sub-unit</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. About NCC Unit */}
      <section id="about" class="py-20 px-6 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        <div>
          <span class="text-ncc-red font-bold text-xs uppercase tracking-widest block mb-2 font-inter">Who We Are</span>
          <h3 class="text-3xl font-bold font-rajdhani text-navy uppercase mb-6 border-b-2 border-gold pb-2 inline-block">
            About Our Unit
          </h3>
          <p class="text-gray-600 font-inter text-sm md:text-base leading-relaxed mb-6">
            The National Cadet Corps (NCC) is the youth wing of the Indian Armed Forces. The AIT Pune NCC sub-unit 
            operates with high standards of military drill, physical fitness, and leadership training. It provides a unique 
            exposure to army environments, camp life, and weapon handling.
          </p>
          <p class="text-gray-600 font-inter text-sm md:text-base leading-relaxed mb-6">
            Our goal is to build strong-character individuals through weekly parades, adventurous camp events, 
            and social initiatives such as blood donation drives, environmental cleanups, and community aid.
          </p>

          <div class="grid grid-cols-3 gap-6 pt-4 font-rajdhani">
            <div class="border-l-4 border-ncc-red pl-4">
              <span class="text-3xl font-bold text-navy">100+</span>
              <p class="text-xs text-gray-500 font-inter font-semibold uppercase mt-1">Active Cadets</p>
            </div>
            <div class="border-l-4 border-gold pl-4">
              <span class="text-3xl font-bold text-navy">15+</span>
              <p class="text-xs text-gray-500 font-inter font-semibold uppercase mt-1">Annual Camps</p>
            </div>
            <div class="border-l-4 border-navy pl-4">
              <span class="text-3xl font-bold text-navy">100%</span>
              <p class="text-xs text-gray-500 font-inter font-semibold uppercase mt-1">Passing Rate</p>
            </div>
          </div>
        </div>

        {/* Vision cards */}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all">
            <div class="bg-navy/10 text-navy p-3 rounded-lg w-fit mb-4">
              <Shield size={24} />
            </div>
            <h4 class="font-bold font-rajdhani text-lg uppercase text-navy mb-2">Core Discipline</h4>
            <p class="text-xs text-gray-500 leading-relaxed font-inter">
              Adherence to military standards of integrity, punctuality, and respect, translating into highly structured daily habits.
            </p>
          </div>
          <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all">
            <div class="bg-ncc-red/10 text-ncc-red p-3 rounded-lg w-fit mb-4">
              <Users size={24} />
            </div>
            <h4 class="font-bold font-rajdhani text-lg uppercase text-navy mb-2">Comradeship</h4>
            <p class="text-xs text-gray-500 leading-relaxed font-inter">
              Building lasting bonds of brotherhood and mutual trust across diverse backgrounds during rigorous training drills and camps.
            </p>
          </div>
          <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all">
            <div class="bg-gold/15 text-[#b07d1e] p-3 rounded-lg w-fit mb-4">
              <Award size={24} />
            </div>
            <h4 class="font-bold font-rajdhani text-lg uppercase text-navy mb-2">Leadership</h4>
            <p class="text-xs text-gray-500 leading-relaxed font-inter">
              Empowering senior cadets with responsibility, commanding drills, managing squads, and organizing college-level events.
            </p>
          </div>
          <div class="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all">
            <div class="bg-green-100 text-green-700 p-3 rounded-lg w-fit mb-4">
              <BookOpen size={24} />
            </div>
            <h4 class="font-bold font-rajdhani text-lg uppercase text-navy mb-2">Service to Nation</h4>
            <p class="text-xs text-gray-500 leading-relaxed font-inter">
              Actively driving community impact programs, national security awareness, and helping during emergencies.
            </p>
          </div>
        </div>
      </section>


      {/* 5. Activities Section */}
      <section id="activities" class="py-20 px-6 max-w-6xl mx-auto">
        <div class="text-center mb-16">
          <span class="text-ncc-red font-bold text-xs uppercase tracking-widest block mb-2 font-inter">Life as a Cadet</span>
          <h3 class="text-3xl font-bold font-rajdhani text-navy uppercase">NCC Training & Activities</h3>
          <div class="w-16 h-1 bg-gold mx-auto mt-4"></div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Card 1 */}
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all">
            <div class="h-48 bg-navy flex items-center justify-center text-white p-6 relative">
              <h4 class="text-2xl font-bold font-rajdhani uppercase tracking-wider text-center">Weekly Parades & Drill</h4>
            </div>
            <div class="p-5">
              <p class="text-xs text-gray-500 leading-relaxed font-inter">
                Rigorous training sessions focused on alignment, squad coordination, and command delivery to instill high discipline.
              </p>
            </div>
          </div>
          {/* Card 2 */}
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all">
            <div class="h-48 bg-ncc-red flex items-center justify-center text-white p-6 relative">
              <h4 class="text-2xl font-bold font-rajdhani uppercase tracking-wider text-center">National Camps</h4>
            </div>
            <div class="p-5">
              <p class="text-xs text-gray-500 leading-relaxed font-inter">
                Participation in Annual Training Camps (ATC), Thal Sainik Camps (TSC), and Republic Day Camps (RDC) representing Pune.
              </p>
            </div>
          </div>
          {/* Card 3 */}
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all">
            <div class="h-48 bg-gold flex items-center justify-center text-white p-6 relative">
              <h4 class="text-2xl font-bold font-rajdhani uppercase tracking-wider text-center text-navy">Weapon Training</h4>
            </div>
            <div class="p-5">
              <p class="text-xs text-gray-500 leading-relaxed font-inter">
                Instruction on firing principles, rifle disassembly, alignment, and range safety protocols overseen by senior officers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Achievements Section */}
      <section id="achievements" className="bg-[#07162C] text-white py-20 overflow-hidden relative">
        <div className="max-w-6xl mx-auto text-center mb-16 px-6">
          <span className="text-ncc-red font-bold text-xs uppercase tracking-widest block mb-2 font-inter">Milestones & Pride</span>
          <h3 className="text-3xl font-bold font-rajdhani uppercase text-white">Unit Achievements</h3>
          <div className="w-16 h-1 bg-gold mx-auto mt-4"></div>
        </div>

        {/* Marquee Wrapper */}
        <div className="relative w-full overflow-hidden flex select-none">
          {/* Left/Right fading gradients to look premium */}
          <div className="absolute left-0 top-0 bottom-0 w-24 bg-gradient-to-r from-[#07162C] to-transparent z-10 pointer-events-none"></div>
          <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-[#07162C] to-transparent z-10 pointer-events-none"></div>

          {/* Scrolling track */}
          <div className="marquee-track py-4">
            
            {/* List 1 */}
            <div className="flex space-x-6 px-3">
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Award className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">Vigyan Veer Trophy</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Awarded for best college turnout in Pune Group parades.</p>
              </div>
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Users className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">5+ RDC Selections</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Cadets represented the state at the prestigious Republic Day Parade in Delhi.</p>
              </div>
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Shield className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">"A" Grade Certificates</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Over 90% of our cadets qualify for B & C certificates with alpha grades.</p>
              </div>
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Award className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">Outstanding Infantry Unit</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Recognized by the 2 MH NCC BN for exceptional training and parade standards.</p>
              </div>
            </div>

            {/* List 2 (Identical Clone for seamless loop) */}
            <div className="flex space-x-6 px-3">
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Award className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">Vigyan Veer Trophy</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Awarded for best college turnout in Pune Group parades.</p>
              </div>
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Users className="text-gold mb-4 animate-pulse" size={36} />
                <h4 class="font-bold font-rajdhani text-base uppercase mb-2">5+ RDC Selections</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Cadets represented the state at the prestigious Republic Day Parade in Delhi.</p>
              </div>
              <div className="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Shield className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">"A" Grade Certificates</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Over 90% of our cadets qualify for B & C certificates with alpha grades.</p>
              </div>
              <div class="w-[300px] shrink-0 p-6 bg-white/5 rounded-2xl border border-white/10 hover:border-gold/40 hover:bg-white/10 transition-all text-center flex flex-col items-center justify-center">
                <Award className="text-gold mb-4 animate-pulse" size={36} />
                <h4 className="font-bold font-rajdhani text-base uppercase mb-2">Outstanding Infantry Unit</h4>
                <p className="text-xs text-gray-300 font-inter leading-relaxed">Recognized by the 2 MH NCC BN for exceptional training and parade standards.</p>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 6.5. Cadet Spotlight & Testimonials */}
      <section class="py-20 px-6 bg-white relative overflow-hidden border-b border-gray-100">
        {/* Abstract decorative elements */}
        <div class="absolute -right-24 top-1/4 w-80 h-80 rounded-full bg-gold/5 blur-3xl"></div>
        <div class="absolute -left-24 bottom-1/4 w-80 h-80 rounded-full bg-navy/5 blur-3xl"></div>

        <div class="max-w-4xl mx-auto relative z-10">
          <div class="text-center mb-12">
            <span class="text-ncc-red font-bold text-xs uppercase tracking-widest block mb-2 font-inter">Cadet Spotlight</span>
            <h3 class="text-3xl font-bold font-rajdhani text-navy uppercase">Cadet Stories & Experiences</h3>
            <div class="w-16 h-1 bg-gold mx-auto mt-4"></div>
          </div>

          {/* Testimonial Card */}
          <div class="relative bg-light-grey rounded-2xl border border-gray-100 shadow-xl p-8 md:p-12 transition-all duration-500 transform hover:scale-[1.01] hover:shadow-2xl">
            {/* Quote Icon */}
            <div class="absolute top-6 right-8 text-gold/25 pointer-events-none">
              <Quote size={64} fill="currentColor" />
            </div>

            <div class="flex flex-col md:flex-row items-center md:items-start space-y-6 md:space-y-0 md:space-x-8">
              {/* Profile Avatar / Initials */}
              <div class={`flex-shrink-0 w-20 h-20 rounded-full flex items-center justify-center font-bold font-rajdhani text-2xl shadow-inner ${TESTIMONIALS[activeTestimonial].avatarColor}`}>
                {TESTIMONIALS[activeTestimonial].initials}
              </div>

              {/* Quote Content */}
              <div class="flex-grow text-center md:text-left">
                {/* Camp Badge */}
                <span class="inline-block px-3 py-1 bg-navy/5 text-navy font-semibold text-xs rounded-full uppercase font-inter mb-4">
                  {TESTIMONIALS[activeTestimonial].camp}
                </span>
                
                {/* Quote Text */}
                <p class="text-gray-600 font-inter italic text-sm md:text-base leading-relaxed mb-6">
                  "{TESTIMONIALS[activeTestimonial].quote}"
                </p>

                {/* Cadet Info */}
                <div>
                  <h4 class="font-bold font-rajdhani text-lg uppercase text-navy leading-none">
                    {TESTIMONIALS[activeTestimonial].name}
                  </h4>
                  <p class="text-xs text-gray-500 font-inter font-medium mt-1">
                    {TESTIMONIALS[activeTestimonial].role}
                  </p>
                </div>
              </div>
            </div>

            {/* Navigation Chevrons */}
            <button 
              onClick={() => setActiveTestimonial((prev) => (prev - 1 + TESTIMONIALS.length) % TESTIMONIALS.length)}
              class="absolute left-2 md:-left-6 top-1/2 -translate-y-1/2 bg-white text-navy hover:text-ncc-red hover:bg-navy hover:text-white p-2 rounded-full border border-gray-100 shadow-md transition-all cursor-pointer focus:outline-none"
              aria-label="Previous Testimonial"
            >
              <ChevronLeft size={20} />
            </button>
            <button 
              onClick={() => setActiveTestimonial((prev) => (prev + 1) % TESTIMONIALS.length)}
              class="absolute right-2 md:-right-6 top-1/2 -translate-y-1/2 bg-white text-navy hover:text-ncc-red hover:bg-navy hover:text-white p-2 rounded-full border border-gray-100 shadow-md transition-all cursor-pointer focus:outline-none"
              aria-label="Next Testimonial"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          {/* Dots Indicator */}
          <div class="flex justify-center space-x-2.5 mt-8">
            {TESTIMONIALS.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setActiveTestimonial(idx)}
                class={`h-2.5 rounded-full transition-all duration-300 ${activeTestimonial === idx ? 'w-8 bg-navy' : 'w-2.5 bg-gray-300 hover:bg-gray-400'}`}
                aria-label={`Go to slide ${idx + 1}`}
              ></button>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Notice Board Section */}
      <section id="notices" class="py-20 px-6 max-w-6xl mx-auto">
        <div class="mb-12 text-center lg:text-left">
          <span class="text-ncc-red font-bold text-xs uppercase tracking-widest block mb-2 font-inter font-semibold">Latest Updates</span>
          <h3 class="text-3xl font-bold font-rajdhani text-navy uppercase">Official Notice Board</h3>
          <div class="w-16 h-1 bg-gold mt-4 mx-auto lg:mx-0"></div>
        </div>

        {notices.length === 0 ? (
          <div class="bg-white p-8 rounded-xl border border-gray-100 text-center shadow-sm">
            <Bell class="mx-auto text-gray-300 mb-4" size={36} />
            <p class="text-sm font-inter text-gray-400">No active circulars at the moment.</p>
          </div>
        ) : (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            {notices.map(notice => (
              <div key={notice.id} class="bg-white p-6 rounded-xl border border-gray-100 shadow-sm relative hover:shadow-md transition-all flex flex-col justify-between">
                {notice.priority === 'Urgent' && (
                  <span class="absolute top-4 right-4 bg-ncc-red text-white text-xs px-2 py-0.5 rounded font-bold font-inter animate-pulse">
                    URGENT
                  </span>
                )}
                <div>
                  <div class="flex items-center space-x-2 text-gray-400 text-xs mb-3 font-inter">
                    <Clock size={14} />
                    <span>{notice.date}</span>
                  </div>
                  <h4 class="font-bold font-rajdhani text-lg uppercase text-navy mb-2 pr-12">{notice.title}</h4>
                  <p class="text-xs text-gray-500 font-inter line-clamp-3 mb-6 leading-relaxed">{notice.description}</p>
                </div>
                
                {notice.attachmentUrl ? (
                  <a 
                    href={`${BACKEND_URL}${notice.attachmentUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    class="text-xs font-semibold text-gold hover:text-navy flex items-center space-x-1"
                  >
                    <span>Download Attachment</span>
                    <ArrowRight size={14} />
                  </a>
                ) : (
                  <span class="text-xs text-gray-400 italic">No attachment</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 8. Contact Section */}
      <section id="contact" class="bg-white py-20 px-6 border-t border-gray-100">
        <div class="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div>
            <span class="text-ncc-red font-bold text-xs uppercase tracking-widest block mb-2 font-inter font-semibold">Get In Touch</span>
            <h3 class="text-3xl font-bold font-rajdhani text-navy uppercase mb-6">Contact NCC Unit</h3>
            <p class="text-gray-500 font-inter text-xs md:text-sm leading-relaxed mb-8">
              For queries related to enrollment, parade schedules, certificate verifications, or camp reporting, feel free to visit our office or reach out via email.
            </p>

            <div class="space-y-4 font-inter">
              <div class="flex items-start space-x-4">
                <div class="bg-navy/5 text-navy p-3 rounded-lg mt-1">
                  <MapPin size={18} />
                </div>
                <div>
                  <h4 class="font-bold text-sm text-navy uppercase">Office Location</h4>
                  <p class="text-xs text-gray-500 mt-1 leading-normal">
                    NCC Office, Ground Floor, Academic Block,<br />
                    Army Institute of Technology (AIT), Alandi Road, Dighi, Pune, Maharashtra - 411015
                  </p>
                </div>
              </div>
              
              <div class="flex items-start space-x-4">
                <div class="bg-navy/5 text-navy p-3 rounded-lg mt-1">
                  <Mail size={18} />
                </div>
                <div>
                  <h4 class="font-bold text-sm text-navy uppercase">Email Address</h4>
                  <p class="text-xs text-gray-500 mt-1">ncc@aitpune.edu.in</p>
                </div>
              </div>

              <div class="flex items-start space-x-4">
                <div class="bg-navy/5 text-navy p-3 rounded-lg mt-1">
                  <Phone size={18} />
                </div>
                <div>
                  <h4 class="font-bold text-sm text-navy uppercase">Phone Number</h4>
                  <p class="text-xs text-gray-500 mt-1">+91 20 2715 7534 (Ext. 204)</p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Contact Form */}
          <div class="p-8 bg-[#F5F6F8] rounded-xl border border-gray-100">
            <h4 class="font-bold font-rajdhani text-lg uppercase text-navy mb-4">Send a Message</h4>
            
            {successMsg && (
              <div class="mb-4 p-3 rounded-lg bg-green-50 border-l-4 border-emerald-500 text-emerald-800 text-xs font-semibold">
                {successMsg}
              </div>
            )}
            
            {errorMsg && (
              <div class="mb-4 p-3 rounded-lg bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleContactSubmit} class="space-y-4 font-inter">
              <div>
                <label class="block text-xs font-semibold text-navy uppercase mb-1">Full Name</label>
                <input 
                  type="text" 
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your Name" 
                  class="w-full px-4 py-2 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:border-gold" 
                  required
                />
              </div>
              <div class="grid grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-semibold text-navy uppercase mb-1">Email</label>
                  <input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your Email" 
                    class="w-full px-4 py-2 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:border-gold" 
                    required
                  />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-navy uppercase mb-1">Subject</label>
                  <input 
                    type="text" 
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject" 
                    class="w-full px-4 py-2 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:border-gold" 
                    required
                  />
                </div>
              </div>
              <div>
                <label class="block text-xs font-semibold text-navy uppercase mb-1">Message</label>
                <textarea 
                  rows="4" 
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Your Message" 
                  class="w-full px-4 py-2 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:border-gold"
                  required
                ></textarea>
              </div>
              <button 
                type="submit"
                disabled={loading}
                class="w-full py-2.5 bg-navy hover:bg-ncc-red text-white text-xs font-bold uppercase rounded-lg transition-all shadow cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Submitting...' : 'Submit Message'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 9. Footer */}
      <footer class="bg-navy text-white py-12 px-6 border-t border-white/5">
        <div class="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 mb-8 font-inter">
          <div>
            <h4 class="font-bold font-rajdhani text-lg uppercase text-gold mb-3">AIT PUNE NCC</h4>
            <p class="text-xs text-gray-400 leading-relaxed max-w-xs">
              Motto of NCC: "Unity and Discipline" (Ekta aur Anushasan). Guiding military youths to lead with virtue and service.
            </p>
          </div>
          <div>
            <h4 class="font-bold font-rajdhani text-lg uppercase text-gold mb-3">Quick Links</h4>
            <div class="grid grid-cols-2 gap-2 text-xs text-gray-400">
              <a href="#about" class="hover:text-white transition-colors">About Us</a>
              <a href="#activities" class="hover:text-white transition-colors">Activities</a>
              <a href="#achievements" class="hover:text-white transition-colors">Achievements</a>
              <a href="#notices" class="hover:text-white transition-colors">Notice Board</a>
              <a href="#contact" class="hover:text-white transition-colors">Contact</a>
            </div>
          </div>
          <div class="flex flex-col items-start">
            <h4 class="font-bold font-rajdhani text-lg uppercase text-gold mb-3">Portal Access</h4>
            <p class="text-xs text-gray-400 mb-4">Are you a Cadet or Admin? Log in to your secure workspace.</p>
            <div class="flex space-x-2">
              <button 
                onClick={() => navigate('/login')} 
                class="px-4 py-2 bg-ncc-red hover:bg-white hover:text-navy text-white text-xs font-bold uppercase rounded transition-all cursor-pointer"
              >
                Portal Login
              </button>
              <button 
                onClick={() => navigate('/register')} 
                class="px-4 py-2 border border-white hover:bg-white hover:text-navy text-white text-xs font-bold uppercase rounded transition-all cursor-pointer"
              >
                Cadet Enrollment
              </button>
            </div>
          </div>
        </div>

        <div class="max-w-6xl mx-auto border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-400 font-inter">
          <p>© {new Date().getFullYear()} Army Institute of Technology, Pune. All Rights Reserved.</p>
          <p class="mt-2 sm:mt-0 font-semibold text-gray-300">
            Designed & Developed by <span class="text-gold">Syed Abrar Ahmed</span>
          </p>
        </div>
      </footer>

    </div>
  );
}
