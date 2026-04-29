import React from 'react'
import Banner from './Banner'
import TopSellers from './TopSellers'
import FreshArrivals from './FreshArrivals'
import Recommended from './Recommended'

const Home = () => {
  return (
    <div className="space-y-16">
      <Banner/>
      <TopSellers/>
      <FreshArrivals/>
      <Recommended/>
    </div>
  )
}

export default Home
