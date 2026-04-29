import React from 'react'
import { Link } from 'react-router-dom'
import footerLogo from '../assets/footer-logo.png'
import { FaFacebook, FaTwitter, FaInstagram } from 'react-icons/fa';

const Footer = () => {
  return (
     <footer className="bg-gray-900 text-white py-10 px-4">
      {}
      <div className="container mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
        {}
        <div className="md:w-1/2 w-full">
          <img src={footerLogo} alt="Logo" className="mb-5 w-36" />
          <ul className="flex flex-col md:flex-row gap-4">
            <li><Link to="/" className="hover:text-primary">Home</Link></li>
            <li><Link to="/search" className="hover:text-primary">Browse Books</Link></li>
            <li><Link to="/about" className="hover:text-primary">About Us</Link></li>
          </ul>
        </div>

        {}
        <div className="md:w-1/2 w-full">
          <p className="mb-4">
            Discover your next great read. Browse our collection of books across all genres.
          </p>
          <p className="text-sm text-gray-400">
            &copy; {new Date().getFullYear()} Book Store. All rights reserved.
          </p>
        </div>
      </div>

      {}
      <div className="container mx-auto flex flex-col md:flex-row justify-between items-center mt-10 border-t border-gray-700 pt-6">
        {}
        <p className="text-sm text-gray-400 mb-4 md:mb-0">
          Built with care for book lovers everywhere.
        </p>

        {}
        <div className="flex gap-6">
          <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" className="hover:text-primary">
            <FaFacebook size={24} />
          </a>
          <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="hover:text-primary">
            <FaTwitter size={24} />
          </a>
          <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" className="hover:text-primary">
            <FaInstagram size={24} />
          </a>
        </div>
      </div>
    </footer>
  )
}

export default Footer